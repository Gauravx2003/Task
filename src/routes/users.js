const express = require('express');
const { z } = require('zod');

const router = express.Router();

// GET /users/profile - Get current user's profile with statistics
router.get('/profile', async (req, res) => {
  const userId = req.user.sub;
  const prisma = req.app.get('prisma');

  try {
    // Get user basic info
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get quiz statistics
    const stats = await prisma.attempt.aggregate({
      where: {
        userId,
        completedAt: { not: null }
      },
      _count: { id: true },
      _avg: { scorePercent: true },
      _max: { scorePercent: true },
      _min: { scorePercent: true }
    });

    // Get subject-wise performance
    const subjectStats = await prisma.attempt.groupBy({
      by: ['quiz'],
      where: {
        userId,
        completedAt: { not: null }
      },
      _avg: { scorePercent: true },
      _count: { id: true }
    });

    // Get recent activity (last 5 attempts)
    const recentActivity = await prisma.attempt.findMany({
      where: {
        userId,
        completedAt: { not: null }
      },
      include: {
        quiz: {
          select: { grade: true, subject: true }
        }
      },
      orderBy: { completedAt: 'desc' },
      take: 5
    });

    // Calculate streak (consecutive days with quiz attempts)
    const streak = await calculateStreak(prisma, userId);

    res.json({
      user,
      statistics: {
        totalQuizzes: stats._count.id || 0,
        averageScore: Math.round((stats._avg.scorePercent || 0) * 100) / 100,
        bestScore: stats._max.scorePercent || 0,
        worstScore: stats._min.scorePercent || 0,
        currentStreak: streak
      },
      subjectPerformance: subjectStats,
      recentActivity
    });

  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch profile', detail: String(error) });
  }
});

// Helper function to calculate streak
async function calculateStreak(prisma, userId) {
  const attempts = await prisma.attempt.findMany({
    where: {
      userId,
      completedAt: { not: null }
    },
    select: { completedAt: true },
    orderBy: { completedAt: 'desc' }
  });

  if (attempts.length === 0) return 0;

  let streak = 0;
  let currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0);

  for (const attempt of attempts) {
    const attemptDate = new Date(attempt.completedAt);
    attemptDate.setHours(0, 0, 0, 0);

    const daysDiff = Math.floor((currentDate - attemptDate) / (1000 * 60 * 60 * 24));

    if (daysDiff === streak) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    } else if (daysDiff > streak) {
      break;
    }
  }

  return streak;
}

module.exports = router;