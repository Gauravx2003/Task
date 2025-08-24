/**
 * Minimal AI client using Groq's OpenAI-compatible endpoint.
 * Set GROQ_API_KEY in your .env.
 * Models: llama-3.1-70b-versatile (recommended), or llama-3.1-8b-instant (cheaper/faster).
 * Node 20+ has global fetch.
 */

const AI_MODEL = process.env.AI_MODEL || 'llama-3.3-70b-versatile';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_API_KEY = process.env.GROQ_API_KEY;

/** Basic chat call */
async function chat(messages, { temperature = 0.2, max_tokens = 1200 } = {}) {
  if (!GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY missing. Add it to your .env');
  }
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: AI_MODEL,
      temperature,
      max_tokens,
      messages
    })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('AI request failed: ' + text);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? '';
  return content;
}

/** JSON-safe helper: asks the model to strictly return JSON and parses it. */
/** JSON-safe helper: asks the model to strictly return JSON and parses it. */
async function chatJSON(system, user, { temperature = 0.1, max_tokens = 1600 } = {}) {
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user + '\n\nReturn ONLY valid JSON. No prose, no markdown, no backticks.' }
  ];

  const text = await chat(messages, { temperature, max_tokens });

  // Strip code fences anywhere, not just start/end
  const cleaned = text
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  try {
    return JSON.parse(cleaned);
    console.log("✅ Parsed AI JSON:", JSON.parse(cleaned));
  } catch (err) {
    console.error("❌ Failed to parse AI JSON:", text);
    throw new Error("AI returned invalid JSON");
  }
}


module.exports = { chat, chatJSON };
