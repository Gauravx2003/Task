const express = require('express');
const { z } = require('zod');

const router = express.Router();

const analyticsSchema = z.object({
  period: z.enum(['day', 'week', 'month', 'year']).default('week'),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional()
});

// GET /analytics/overview - Get system-wide analytics
router.get('/overview', async (req, res) => {
  const prisma = req.app.get('prisma');

  try {
    const params = analyticsSchema.parse(req.query);
    const { period, startDate, endDate } = params;

    // Calculate date range
    const now = new Date();
    let fromDate = startDate ? new Date(startDate) : new Date();
    let toDate = endDate ? new Date(endDate) : now;

    if (!startDate) {
      switch (period) {
        case 'day':
          fromDate.setDate(now.getDate() - 1);
          break;
        case 'week':
          fromDate.setDate(now.getDate() - 7);
          break;
        case 'month':
          fromDate.setMonth(now.getMonth() - 1);
          break;
        case 'year':
          fromDate.setFullYear(now.getFullYear() - 1);
          break;
      }
    }

    // Basic metrics
    const [
      totalUsers,
      totalQuizzes,
      totalAttempts,
      completedAttempts,
      activeUsers
    ] = await Promise.all([
      prisma.user.count(),
      prisma.quiz.count(),
      prisma.attempt.count(),
      prisma.attempt.count({ where: { completedAt: { not: null } } }),
      prisma.user.count({
        where: {
          attempts: {
            some: {
              completedAt: {
                gte: fromDate,
                lte: toDate
              }
            }
          }
        }
      })
    ]);

    // Performance metrics
    const performanceStats = await prisma.attempt.aggregate({
      where: {
        completedAt: {
          gte: fromDate,
          lte: toDate,
          not: null
        }
      },
      _avg: { scorePercent: true },
      _count: { id: true }
    });

    // Subject popularity
    const subjectStats = await prisma.quiz.groupBy({
      by: ['subject'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10
    });

    // Grade distribution
    const gradeStats = await prisma.quiz.groupBy({
      by: ['grade'],
      _count: { id: true },
      orderBy: { grade: 'asc' }
    });

    // Daily activity (for charts)
    const dailyActivity = await getDailyActivity(prisma, fromDate, toDate);

    // Top performers
    const topPerformers = await prisma.attempt.groupBy({
      by: ['userId'],
      where: {
        completedAt: {
          gte: fromDate,
          lte: toDate,
          not: null
        }
      },
      _avg: { scorePercent: true },
      _count: { id: true },
      orderBy: { _avg: { scorePercent: 'desc' } },
      take: 5
    });

    // Get usernames for top performers
    const topPerformersWithNames = await Promise.all(
      topPerformers.map(async (performer) => {
        const user = await prisma.user.findUnique({
          where: { id: performer.userId },
          select: { username: true }
        });
        return {
          username: user?.username || 'Unknown',
          averageScore: Math.round((performer._avg.scorePercent || 0) * 100) / 100,
          totalAttempts: performer._count.id
        };
      })
    );

    res.json({
      period,
      dateRange: { from: fromDate, to: toDate },
      overview: {
        totalUsers,
        totalQuizzes,
        totalAttempts,
        completedAttempts,
        activeUsers,
        completionRate: totalAttempts > 0 ? Math.round((completedAttempts / totalAttempts) * 100) : 0,
        averageScore: Math.round((performanceStats._avg.scorePercent || 0) * 100) / 100
      },
      subjectPopularity: subjectStats.map(s => ({
        subject: s.subject,
        quizCount: s._count.id
      })),
      gradeDistribution: gradeStats.map(g => ({
        grade: g.grade,
        quizCount: g._count.id
      })),
      dailyActivity,
      topPerformers: topPerformersWithNames
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid parameters', details: error.errors });
    }
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics', detail: String(error) });
  }
});

// Helper function to get daily activity
async function getDailyActivity(prisma, fromDate, toDate) {
  const attempts = await prisma.attempt.findMany({
    where: {
      completedAt: {
        gte: fromDate,
        lte: toDate,
        not: null
      }
    },
    select: {
      completedAt: true,
      scorePercent: true
    }
  });

  // Group by date
  const dailyData = {};
  attempts.forEach(attempt => {
    const date = attempt.completedAt.toISOString().split('T')[0];
    if (!dailyData[date]) {
      dailyData[date] = { count: 0, totalScore: 0 };
    }
    dailyData[date].count++;
    dailyData[date].totalScore += Number(attempt.scorePercent || 0);
  });

  // Convert to array format
  return Object.entries(dailyData).map(([date, data]) => ({
    date,
    attempts: data.count,
    averageScore: Math.round((data.totalScore / data.count) * 100) / 100
  })).sort((a, b) => a.date.localeCompare(b.date));
}

// GET /analytics/user/:userId - Get specific user analytics
router.get('/user/:userId', async (req, res) => {
  const { userId } = req.params;
  const currentUserId = req.user.sub;
  const prisma = req.app.get('prisma');

  try {
    // Only allow users to see their own analytics (or implement admin check)
    if (userId !== currentUserId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, createdAt: true }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // User's quiz performance over time
    const attempts = await prisma.attempt.findMany({
      where: {
        userId,
        completedAt: { not: null }
      },
      include: {
        quiz: { select: { subject: true, grade: true } }
      },
      orderBy: { completedAt: 'asc' }
    });

    // Performance trends
    const performanceTrend = attempts.map((attempt, index) => ({
      attemptNumber: index + 1,
      score: Number(attempt.scorePercent || 0),
      subject: attempt.quiz.subject,
      date: attempt.completedAt
    }));

    // Subject-wise performance
    const subjectPerformance = {};
    attempts.forEach(attempt => {
      const subject = attempt.quiz.subject;
      if (!subjectPerformance[subject]) {
        subjectPerformance[subject] = { scores: [], count: 0 };
      }
      subjectPerformance[subject].scores.push(Number(attempt.scorePercent || 0));
      subjectPerformance[subject].count++;
    });

    const subjectStats = Object.entries(subjectPerformance).map(([subject, data]) => ({
      subject,
      averageScore: Math.round((data.scores.reduce((a, b) => a + b, 0) / data.count) * 100) / 100,
      bestScore: Math.max(...data.scores),
      totalAttempts: data.count,
      improvement: data.scores.length > 1 ? 
        Math.round((data.scores[data.scores.length - 1] - data.scores[0]) * 100) / 100 : 0
    }));

    res.json({
      user,
      summary: {
        totalAttempts: attempts.length,
        averageScore: attempts.length > 0 ? 
          Math.round((attempts.reduce((sum, a) => sum + Number(a.scorePercent || 0), 0) / attempts.length) * 100) / 100 : 0,
        bestScore: attempts.length > 0 ? Math.max(...attempts.map(a => Number(a.scorePercent || 0))) : 0,
        subjectsAttempted: Object.keys(subjectPerformance).length
      },
      performanceTrend,
      subjectPerformance: subjectStats
    });

  } catch (error) {
    console.error('User analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch user analytics', detail: String(error) });
  }
});

module.exports = router;