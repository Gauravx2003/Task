const { chatJSON, chat } = require('./ai');

/** Deterministic MCQ grading */
function gradeMCQ(answerKey, given) {
  const correctId = String(answerKey?.correctOptionId || '').trim().toUpperCase();
  const chosen = String(given?.optionId || '').trim().toUpperCase();

  const ok = correctId && chosen && correctId === chosen;

  return { 
    isCorrect: ok, 
    score: ok ? 1 : 0, 
    feedback: ok ? 'Correct' : `Incorrect (Expected: ${correctId}, Got: ${chosen})` 
  };
}


/** Short-answer grading via AI (0..1) */
async function gradeShortAnswerAI(question, answerKey, givenText) {
  const rubric = answerKey?.rubric || 'Use the keywords as the main rubric.';
  const keywords = Array.isArray(answerKey?.keywords) ? answerKey.keywords : [];

  const system = 'You are a fair grader. Consider synonyms, scientific phrasing, and equivalent wording as correct. If the student answer demonstrates understanding, award full credit. Only with completely wrong answers give 0. Only return JSON with { "score": number(0..1), "feedback": string }.';
  const user = `Question: ${question.text}
Rubric: ${rubric}
Keywords: ${JSON.stringify(keywords)}
Student answer: ${givenText || ''}`;

  try {
    const result = await chatJSON(system, user, { temperature: 0.0, max_tokens: 300 });
    const score = typeof result.score === 'number' ? Math.max(0, Math.min(1, result.score)) : 0;
    return { isCorrect: score >= 0.5, score, feedback: result.feedback || '' };
  } catch {
    const lower = (givenText || '').toLowerCase();
    const hits = keywords.filter(k => lower.includes(String(k).toLowerCase())).length;
    const score = keywords.length ? hits / keywords.length : 0;
    return { isCorrect: score >= 0.5, score, feedback: 'Keyword match fallback' };
  }
}

/** Suggestions after grading */
async function generateSuggestions(mistakes, subject, scorePercent) {
  const system = `You are an expert tutor providing personalized study recommendations. 

IMPORTANT RULES:
1. Base suggestions on the specific SUBJECT and student's PERFORMANCE
2. Provide SUBJECT-SPECIFIC study strategies and resources
3. Consider the student's SCORE to tailor recommendations
4. Focus on the specific MISTAKES made
5. Give actionable, practical advice
6. Be encouraging and constructive
7. Suggest specific topics or concepts to review

Return exactly 2 personalized study recommendations as a JSON array of strings.`;

  const performanceLevel = scorePercent >= 90 ? 'excellent' : 
                          scorePercent >= 80 ? 'good' : 
                          scorePercent >= 70 ? 'fair' : 
                          scorePercent >= 60 ? 'needs improvement' : 'struggling';

  const user = `Subject: ${subject}
Student Performance: ${performanceLevel} (${scorePercent}%)
Mistakes Made: ${JSON.stringify(mistakes)}

Provide 2 specific, actionable study recommendations for this student in ${subject}.`;

  try {
    const arr = await chatJSON(system, user, { temperature: 0.4, max_tokens: 300 });
    if (Array.isArray(arr) && arr.length) return arr.slice(0, 2);
    
    // Fallback suggestions based on performance
    if (scorePercent >= 80) {
      return [
        `Continue exploring advanced ${subject} concepts to maintain your strong performance.`,
        `Try challenging yourself with more complex ${subject} problems to further develop your skills.`
      ];
    } else if (scorePercent >= 60) {
      return [
        `Review the fundamental concepts in ${subject} that you missed in this quiz.`,
        `Practice more ${subject} problems focusing on the areas where you made mistakes.`
      ];
    } else {
      return [
        `Start with the basics of ${subject} and build a strong foundation.`,
        `Consider seeking additional help or resources for ${subject} concepts.`
      ];
    }
  } catch {
    return [
      `Review the ${subject} concepts you struggled with in this quiz.`,
      `Practice more ${subject} problems to improve your understanding.`
    ];
  }
}

/** Hint generation */
async function generateHint(questionText, userAnswer) {
  const system = `You are a helpful tutor providing strategic hints. Your hints should:

1. GUIDE the student toward the answer without giving it away
2. Focus on the THINKING PROCESS or APPROACH needed
3. Reference relevant CONCEPTS or PRINCIPLES
4. Be SPECIFIC to the question content
5. Consider the student's answer to provide targeted guidance
6. Use phrases like "Consider...", "Think about...", "Remember that..."
7. Avoid direct answers or obvious clues

Keep hints concise (1-2 sentences) and educational.`;

  const user = `Question: ${questionText}
Student's Answer: ${userAnswer || '(no answer provided)'}

Provide a helpful hint that guides the student toward the correct approach without revealing the answer.`;

  try {
    const hint = await chat([{ role: 'system', content: system }, { role: 'user', content: user }], { temperature: 0.5, max_tokens: 150 });
    return String(hint || 'Consider the key concepts involved in this question.').trim();
  } catch {
    return 'Consider the key concepts involved in this question.';
  }
}

module.exports = { gradeMCQ, gradeShortAnswerAI, generateSuggestions, generateHint };
