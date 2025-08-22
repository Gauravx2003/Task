/**
 * Adaptive difficulty mix based on user's average score across recent attempts.
 */
async function getAdaptiveMix(prisma, userId, count = 10) {
    const recent = await prisma.attempt.findMany({
      where: { userId, scorePercent: { not: null } },
      orderBy: { completedAt: 'desc' },
      take: 10
    });
  
    const avg = recent.length
      ? recent.reduce((s, a) => s + Number(a.scorePercent || 0), 0) / recent.length
      : 0;
  
    let weights;
    if (avg >= 80) weights = { easy: 2, medium: 5, hard: 3 };
    else if (avg >= 50) weights = { easy: 4, medium: 4, hard: 2 };
    else weights = { easy: 6, medium: 3, hard: 1 };
  
    const total = weights.easy + weights.medium + weights.hard;
    const factor = count / total;
    const mix = {
      easy: Math.round(weights.easy * factor),
      medium: Math.round(weights.medium * factor),
      hard: Math.round(weights.hard * factor)
    };
    let sum = mix.easy + mix.medium + mix.hard;
    while (sum < count) { mix.easy++; sum++; }
    while (sum > count) { if (mix.hard > 0) { mix.hard--; } else if (mix.medium > 0) { mix.medium--; } else { mix.easy--; } sum--; }
    return mix;
  }
  
  module.exports = { getAdaptiveMix };
  