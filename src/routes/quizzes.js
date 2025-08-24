const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { z } = require('zod');

const { getAdaptiveMix } = require('../services/adaptive');
const { chatJSON } = require('../services/ai');
const { QuestionArraySchema } = require('../services/validators');
const { gradeMCQ, gradeShortAnswerAI, generateSuggestions, generateHint } = require('../services/scoring');
const { sendQuizResults } = require('../services/email');

const router = express.Router();


const generateSchema = z.object({
  grade: z.string().min(1),
  subject: z.string().min(1),
  count: z.number().int().min(1).max(50).default(10),
});

// Day 1: return stub data but write a Quiz row in DB
// POST /quizzes/generate
router.post('/generate', async (req, res) => {
  const userId = req.user.sub;
  const { grade, subject, count = 5 } = req.body;

  try {
    // 1. Get adaptive difficulty mix
    const mix = await getAdaptiveMix(prisma, userId, count);

    // 2. Ask AI for questions
    const system = `You are an expert tutor creating diverse, engaging quiz questions. Return a JSON array of questions.

IMPORTANT RULES:
- Vary question types, topics, and approaches within the subject
- Use different contexts, scenarios, and real-world applications
- Mix conceptual, analytical, and practical questions
- Ensure questions are age-appropriate for the grade level
- Make each question unique and engaging

Each object must have: id(string), type("mcq" or "short"), difficulty("easy"/"medium"/"hard"), text(string).
If mcq: include options(array of {id,text}) and answerKey.correctOptionId.
If short: include answerKey.keywords (array of strings).

For MCQs: Make distractors plausible but clearly incorrect.`;  

    const userPrompt = `Subject: ${subject}, Grade: ${grade}.
Generate ${count} diverse questions with this difficulty split: ${JSON.stringify(mix)}.

Focus on different aspects of ${subject}:
- Core concepts and fundamentals
- Real-world applications
- Problem-solving scenarios
- Critical thinking challenges
- Practical examples

Ensure variety in question styles and topics.
Session ID: ${Date.now()} (for randomization)`;

    const questionsRaw = await chatJSON(system, userPrompt, { temperature: 0.9, max_tokens: 1500 });
    const questions = QuestionArraySchema.parse(questionsRaw);

    // 3. Normalize MCQ option IDs (A, B, C, D)
    const normalizedQuestions = questions.map(q => {
      if (q.type === 'mcq' && Array.isArray(q.options)) {
        const letters = ['A', 'B', 'C', 'D'];
        const newOptions = q.options.map((opt, idx) => ({
          id: letters[idx] || `X${idx}`, // fallback if >4
          text: opt.text
        }));

        // remap correctOptionId to the new letter
        let newAnswerKey = q.answerKey;
        if (q.answerKey?.correctOptionId) {
          const originalIndex = q.options.findIndex(o => 
            String(o.id).toLowerCase() === String(q.answerKey.correctOptionId).toLowerCase()
          );
          if (originalIndex >= 0) {
            newAnswerKey = { correctOptionId: letters[originalIndex] };
          }
        }

        return { ...q, options: newOptions, answerKey: newAnswerKey };
      }
      return q;
    });

    // 4. Save quiz + questions in DB
    const quiz = await prisma.quiz.create({
      data: {
        grade,
        subject,
        creatorUserId: userId,
        difficultyMix: mix,
        questions: {
          create: normalizedQuestions.map(q => ({
            text: q.text,
            type: q.type,
            difficulty: q.difficulty,
            options: q.options ? { set: q.options } : undefined,
            answerKey: q.answerKey ? q.answerKey : undefined
          }))
        }
      },
      include: { questions: true }
    });

    // 5. Hide answers before sending back
    const safeQuestions = quiz.questions.map(q => ({
      id: q.id,
      text: q.text,
      type: q.type,
      difficulty: q.difficulty,
      options: q.options,
      answerKey: q.answerKey
    }));
    
    

    res.json({ quizId: quiz.id, questions: safeQuestions });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'AI generation failed', detail: String(err) });
  }
});



// POST /quizzes/:quizId/questions/:questionId/hint
router.post('/:quizId/questions/:questionId/hint', async (req, res) => {
  const { quizId, questionId } = req.params;
  const { userAnswer } = req.body;

  try {
    const question = await prisma.question.findFirst({
      where: { id: questionId, quizId }
    });
    if (!question) return res.status(404).json({ error: 'Question not found' });

    const hint = await generateHint(question.text, userAnswer?.text || '');
    res.json({ hint });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Hint generation failed' });
  }
});


// POST /quizzes/:quizId/submit
router.post('/:quizId/submit', async (req, res) => {
  const { quizId } = req.params;
  const userId = req.user.sub;
  const { answers } = req.body;

  try {
    // 1. Find quiz & its questions
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      include: { questions: true }
    });
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });

    // 2. Create attempt
    const attempt = await prisma.attempt.create({
      data: {
        quizId,
        userId,
        startedAt: new Date()
      }
    });

    let totalScore = 0;
    const perQuestion = [];
    const mistakes = [];

    // 3. Grade each answer
    for (const ans of answers) {
      const q = quiz.questions.find(q => q.id === ans.questionId);
      if (!q) continue;

      let result;
      if (q.type === 'mcq') {
        result = gradeMCQ(q.answerKey, ans.value);
      } else if (q.type === 'short') {
        result = await gradeShortAnswerAI(q, q.answerKey, ans.value?.text || '');
      }

      // store answer in DB
      await prisma.answer.create({
        data: {
          attemptId: attempt.id,
          questionId: q.id,
          givenAnswer: ans.value,
          isCorrect: result.isCorrect,
          score: result.score,
          feedback: result.feedback
        }
      });

      totalScore += result.score;
      perQuestion.push({ questionId: q.id, ...result });
      if (!result.isCorrect) mistakes.push({ question: q.text, feedback: result.feedback });
    }

    
    // 4. Compute final scores
    const maxScore = quiz.questions.length; // 1 point per question
    const scorePercent = Math.round((totalScore / maxScore) * 100);


    // 5. Generate suggestions (AI, fallback safe)
    const suggestions = await generateSuggestions(mistakes, quiz.subject, scorePercent);

    // 6. Save attempt result
    await prisma.attempt.update({
      where: { id: attempt.id },
      data: { completedAt: new Date(), scorePercent }
    });

    // 7. Send email notification (if user has email)
    let emailResult = null;
    try {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      console.log('User data for email:', { userId, userEmail: user?.email, hasEmail: !!user?.email });
      
      if (user?.email) {
        emailResult = await sendQuizResults(user.email, 
          { ...attempt, completedAt: new Date(), scorePercent }, 
          quiz, 
          perQuestion, 
          suggestions
        );
      } else {
        console.log('No email found for user:', userId);
      }
    } catch (emailError) {
      console.error('Email notification failed:', emailError);
      // Don't fail the request if email fails
    }

    // 8. Return result
    res.json({
      attemptId: attempt.id,
      totalScore,
      maxScore,
      scorePercent,
      perQuestion,
      suggestions,
      emailSent: emailResult?.success || false
    });
    
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Submit failed', detail: String(err) });
  }
});


// GET /quizzes/history
router.get('/history', async (req, res) => {
  const userId = req.user.sub;
  const { grade, subject, minMarks, from, to, page = 1, pageSize = 20 } = req.query;

  try {
    const where = {
      userId,
      completedAt: { not: null }
    };

    // Join filters from query params
    if (grade) where.quiz = { ...(where.quiz || {}), grade: String(grade) };
    if (subject) where.quiz = { ...(where.quiz || {}), subject: String(subject) };
    if (minMarks) where.scorePercent = { gte: Number(minMarks) };
    if (from || to) {
      where.completedAt = {};
      if (from) where.completedAt.gte = new Date(from);
      if (to) where.completedAt.lte = new Date(to);
    }

    const results = await prisma.attempt.findMany({
      where,
      include: {
        quiz: { select: { grade: true, subject: true } }
      },
      orderBy: { completedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: Math.min(Number(pageSize), 100)
    });

    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch history', detail: String(err) });
  }
});

// POST /quizzes/:quizId/retry
router.post('/:quizId/retry', async (req, res) => {
  const { quizId } = req.params;
  const userId = req.user.sub;

  try {
    const quiz = await prisma.quiz.findUnique({ where: { id: quizId } });
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });

    const attempt = await prisma.attempt.create({
      data: {
        quizId,
        userId,
        startedAt: new Date()
      }
    });

    res.json({ attemptId: attempt.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Retry failed', detail: String(err) });
  }
});


// GET /quizzes/leaderboard
router.get('/leaderboard', async (req, res) => {
  const { grade, subject, limit = 10, includeStats = 'false', period } = req.query;

  try {
    if (!grade || !subject) {
      return res.status(400).json({
        error: 'Both grade and subject are required'
      });
    }

    const limitNum = Math.min(Math.max(parseInt(limit) || 10, 1), 50);

    // Base where clause
    const whereClause = {
      completedAt: { not: null },
      scorePercent: { not: null },
      quiz: {
        grade: String(grade),
        subject: String(subject)
      }
    };

    if (period) {
      const now = new Date();
      let startDate;
      switch (period) {
        case 'today':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          break;
        case 'week':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'month':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          break;
        case 'year':
          startDate = new Date(now.getFullYear(), 0, 1);
          break;
        default:
          return res.status(400).json({ error: 'Invalid period. Use: today, week, month, year' });
      }
      whereClause.completedAt = { ...whereClause.completedAt, gte: startDate };
    }

    // Step 1: Group by userId + quizId, take max score
    const grouped = await prisma.attempt.groupBy({
      by: ['userId', 'quizId'],
      where: whereClause,
      _max: {
        scorePercent: true,
        completedAt: true
      }
    });

    // Step 2: Fetch details for those max scores
    const attempts = await Promise.all(
      grouped.map(async g => {
        const bestAttempt = await prisma.attempt.findFirst({
          where: {
            userId: g.userId,
            quizId: g.quizId,
            scorePercent: g._max.scorePercent
          },
          include: {
            user: { select: { id: true, username: true } },
            quiz: { select: { id: true, grade: true, subject: true } }
          },
          orderBy: { completedAt: 'asc' } // break ties on earlier completion
        });
        return bestAttempt;
      })
    );

    // Step 3: Sort by scorePercent desc, then completedAt asc
    const sortedAttempts = attempts
      .filter(Boolean)
      .sort((a, b) => {
        if (b.scorePercent !== a.scorePercent) {
          return b.scorePercent - a.scorePercent;
        }
        return new Date(a.completedAt) - new Date(b.completedAt);
      })
      .slice(0, limitNum);

    // Step 4: Transform to response
    const leaderboardData = sortedAttempts.map((attempt, index) => ({
      rank: index + 1,
      username: attempt.user.username,
      scorePercent: attempt.scorePercent,
      completedAt: attempt.completedAt,
      quizId: attempt.quiz.id,
      attemptId: attempt.id
    }));

    // Stats (optional)
    let stats = null;
    if (includeStats === 'true') {
      const scores = attempts.map(a => Number(a.scorePercent));
      if (scores.length > 0) {
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        const sorted = [...scores].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];

        stats = {
          totalParticipants: scores.length,
          averageScore: Math.round(avg * 100) / 100,
          medianScore: median,
          highestScore: Math.max(...scores),
          lowestScore: Math.min(...scores)
        };
      }
    }

    res.json({
      grade,
      subject,
      totalEntries: leaderboardData.length,
      leaderboard: leaderboardData,
      ...(stats && { stats })
    });

  } catch (err) {
    console.error('Leaderboard query failed:', err);
    res.status(500).json({
      error: 'Failed to fetch leaderboard',
      detail: String(err)
    });
  }
});


module.exports = router;

