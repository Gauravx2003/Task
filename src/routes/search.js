const express = require('express');
const { z } = require('zod');

const router = express.Router();

const searchSchema = z.object({
  query: z.string().min(1).optional(),
  grade: z.string().optional(),
  subject: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  minScore: z.number().min(0).max(100).optional(),
  maxScore: z.number().min(0).max(100).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(10)
});

// GET /search/quizzes - Search and filter quizzes
router.get('/quizzes', async (req, res) => {
  const userId = req.user.sub;
  const prisma = req.app.get('prisma');

  try {
    const params = searchSchema.parse({
      ...req.query,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 10,
      minScore: req.query.minScore ? parseFloat(req.query.minScore) : undefined,
      maxScore: req.query.maxScore ? parseFloat(req.query.maxScore) : undefined
    });

    const { query, grade, subject, difficulty, minScore, maxScore, dateFrom, dateTo, page, limit } = params;
    const offset = (page - 1) * limit;

    // Build where clause
    const whereClause = {
      attempts: {
        some: {
          userId,
          completedAt: { not: null }
        }
      }
    };

    // Add filters
    if (grade) whereClause.grade = grade;
    if (subject) whereClause.subject = { contains: subject, mode: 'insensitive' };
    
    // Text search in questions
    if (query) {
      whereClause.questions = {
        some: {
          text: { contains: query, mode: 'insensitive' }
        }
      };
    }

    // Difficulty filter
    if (difficulty) {
      whereClause.questions = {
        ...whereClause.questions,
        some: {
          ...whereClause.questions?.some,
          difficulty
        }
      };
    }

    // Score and date filters need to be applied to attempts
    const attemptFilters = {};
    if (minScore !== undefined || maxScore !== undefined) {
      attemptFilters.scorePercent = {};
      if (minScore !== undefined) attemptFilters.scorePercent.gte = minScore;
      if (maxScore !== undefined) attemptFilters.scorePercent.lte = maxScore;
    }

    if (dateFrom || dateTo) {
      attemptFilters.completedAt = {};
      if (dateFrom) attemptFilters.completedAt.gte = new Date(dateFrom);
      if (dateTo) attemptFilters.completedAt.lte = new Date(dateTo);
    }

    // Get quizzes with user's best attempt
    const quizzes = await prisma.quiz.findMany({
      where: whereClause,
      include: {
        attempts: {
          where: {
            userId,
            completedAt: { not: null },
            ...attemptFilters
          },
          orderBy: { scorePercent: 'desc' },
          take: 1,
          select: {
            id: true,
            scorePercent: true,
            completedAt: true
          }
        },
        questions: {
          select: {
            id: true,
            type: true,
            difficulty: true
          }
        },
        _count: {
          select: { questions: true }
        }
      },
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' }
    });

    // Filter out quizzes that don't match attempt criteria
    const filteredQuizzes = quizzes.filter(quiz => quiz.attempts.length > 0);

    // Get total count for pagination
    const totalCount = await prisma.quiz.count({ where: whereClause });

    // Format response
    const results = filteredQuizzes.map(quiz => ({
      id: quiz.id,
      grade: quiz.grade,
      subject: quiz.subject,
      questionCount: quiz._count.questions,
      questionTypes: [...new Set(quiz.questions.map(q => q.type))],
      difficulties: [...new Set(quiz.questions.map(q => q.difficulty))],
      bestAttempt: quiz.attempts[0] || null,
      createdAt: quiz.createdAt
    }));

    res.json({
      results,
      pagination: {
        page,
        limit,
        total: totalCount,
        pages: Math.ceil(totalCount / limit)
      },
      filters: {
        query,
        grade,
        subject,
        difficulty,
        minScore,
        maxScore,
        dateFrom,
        dateTo
      }
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid search parameters', details: error.errors });
    }
    console.error('Search error:', error);
    res.status(500).json({ error: 'Search failed', detail: String(error) });
  }
});

// GET /search/suggestions - Get search suggestions
router.get('/suggestions', async (req, res) => {
  const { type } = req.query;
  const prisma = req.app.get('prisma');

  try {
    let suggestions = [];

    switch (type) {
      case 'subjects':
        const subjects = await prisma.quiz.groupBy({
          by: ['subject'],
          _count: { subject: true },
          orderBy: { _count: { subject: 'desc' } },
          take: 10
        });
        suggestions = subjects.map(s => ({ value: s.subject, count: s._count.subject }));
        break;

      case 'grades':
        const grades = await prisma.quiz.groupBy({
          by: ['grade'],
          _count: { grade: true },
          orderBy: { grade: 'asc' },
          take: 20
        });
        suggestions = grades.map(g => ({ value: g.grade, count: g._count.grade }));
        break;

      default:
        return res.status(400).json({ error: 'Invalid suggestion type. Use: subjects, grades' });
    }

    res.json({ suggestions });

  } catch (error) {
    console.error('Suggestions error:', error);
    res.status(500).json({ error: 'Failed to fetch suggestions', detail: String(error) });
  }
});

module.exports = router;