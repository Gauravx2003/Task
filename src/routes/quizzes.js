const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { z } = require('zod');

const { getAdaptiveMix } = require('../services/adaptive');
const { chatJSON } = require('../services/ai');
const { QuestionArraySchema } = require('../services/validators');
const { gradeMCQ, gradeShortAnswerAI, generateSuggestions, generateHint } = require('../services/scoring');

const router = express.Router();


const generateSchema = z.object({
  grade: z.string().min(1),
  subject: z.string().min(1),
  count: z.number().int().min(1).max(50).default(10),
});

// Day 1: return stub data but write a Quiz row in DB
// POST /quizzes/generate
router.post('/generate', async (req, res) => {
  console.log("Request ", req.body)
  const userId = req.user.sub;
  const { grade, subject, count = 5 } = req.body;

  try {
    // 1. Get adaptive difficulty mix
    const mix = await getAdaptiveMix(prisma, userId, count);

    // 2. Ask AI for questions
    const system = `You are an expert tutor. Return a JSON array of quiz questions. 
Each object must have: id(string), type("mcq" or "short"), difficulty("easy"/"medium"/"hard"), text(string).
If mcq: include options(array of {id,text}) and answerKey.correctOptionId.
If short: include answerKey.keywords (array of strings).`;

    const userPrompt = `Subject: ${subject}, Grade: ${grade}.
Generate ${count} questions with this difficulty split: ${JSON.stringify(mix)}.`;

    const questionsRaw = await chatJSON(system, userPrompt, { temperature: 0.7, max_tokens: 1500 });
    const questions = QuestionArraySchema.parse(questionsRaw);

    // 3. Save quiz + questions in DB
    const quiz = await prisma.quiz.create({
      data: {
        grade,
        subject,
        creatorUserId: userId,
        difficultyMix: mix,
        questions: {
          create: questions.map(q => ({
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

    // 4. Hide answers before sending back
    const safeQuestions = quiz.questions.map(q => ({
      id: q.id,
      text: q.text,
      type: q.type,
      difficulty: q.difficulty,
      options: q.options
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

    // 4. Compute % score
    const scorePercent = Math.round((totalScore / quiz.questions.length) * 100);

    // 5. Generate suggestions (AI, fallback safe)
    const suggestions = await generateSuggestions(mistakes);

    // 6. Save attempt result
    await prisma.attempt.update({
      where: { id: attempt.id },
      data: { completedAt: new Date(), scorePercent }
    });

    // 7. Return result
    res.json({
      attemptId: attempt.id,
      scorePercent,
      perQuestion,
      suggestions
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


module.exports = router;

