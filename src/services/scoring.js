const { chatJSON, chat } = require('./ai');

/** Deterministic MCQ grading */
function gradeMCQ(answerKey, given) {
  const correctId = answerKey?.correctOptionId;
  const chosen = given?.optionId;
  const ok = !!correctId && !!chosen && correctId === chosen;
  return { isCorrect: ok, score: ok ? 1 : 0, feedback: ok ? 'Correct' : 'Incorrect' };
}

/** Short-answer grading via AI (0..1) */
async function gradeShortAnswerAI(question, answerKey, givenText) {
  const rubric = answerKey?.rubric || 'Use the keywords as the main rubric.';
  const keywords = Array.isArray(answerKey?.keywords) ? answerKey.keywords : [];

  const system = 'You are a strict but fair grader. Only return JSON with { "score": number(0..1), "feedback": string }.';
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
async function generateSuggestions(mistakes) {
  const system = 'You are a helpful tutor. Return exactly 2 short, actionable study tips as a JSON array of strings.';
  const user = `Mistakes: ${JSON.stringify(mistakes)}`;
  try {
    const arr = await chatJSON(system, user, { temperature: 0.3, max_tokens: 200 });
    if (Array.isArray(arr) && arr.length) return arr.slice(0, 2);
    return ['Review your mistakes.', 'Practice more examples.'];
  } catch {
    return ['Review your mistakes.', 'Practice more examples.'];
  }
}

/** Hint generation */
async function generateHint(questionText, userAnswer) {
  const system = 'You give concise, non-spoiler hints.';
  const user = `Question: ${questionText}\nUser Answer: ${userAnswer || ''}`;
  try {
    const hint = await chat([{ role: 'system', content: system }, { role: 'user', content: user }], { temperature: 0.7, max_tokens: 120 });
    return String(hint || 'Think about the main concept.').trim();
  } catch {
    return 'Think about the main concept.';
  }
}

module.exports = { gradeMCQ, gradeShortAnswerAI, generateSuggestions, generateHint };
