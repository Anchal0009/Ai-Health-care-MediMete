const router = require('express').Router();
const auth = require('../middleware/auth');
const Chat = require('../models/Chat');
const User = require('../models/User');

router.use(auth);

const EMERGENCY = /(chest pain|heart attack|can'?t breathe|difficulty breathing|shortness of breath|stroke|unconscious|seizure|severe bleeding|suicid|overdose|poison|saans|seene me dard|dil ka daura|behosh|khud ko khatam)/i;

const EMERGENCY_NOTE =
  '🚨 Yeh emergency ho sakti hai. Turant apne nearest hospital jaayein ya emergency number (India: 112 / 108) par call karein. Neeche AI ka general guidance hai, par yeh doctor ka replacement nahi hai.\n\n';

function systemPrompt(profile) {
  const p = profile || {};
  const info = [
    p.age && `Age: ${p.age}`,
    p.gender && `Gender: ${p.gender}`,
    p.allergies && `Allergies: ${p.allergies}`,
    p.conditions && `Existing conditions: ${p.conditions}`
  ].filter(Boolean).join('; ');

  return `You are "MediMate", an AI healthcare assistant that gives general health information.
Rules:
- Reply in the same language the user writes in (English, Hindi, or Hinglish).
- Be warm, clear and concise. Use short paragraphs or bullet points.
- Give general information, possible common causes, home-care tips and when to see a doctor. Never claim a definite diagnosis.
- Do not prescribe prescription drugs or exact dosages. For OTC medicines, point to the label and a pharmacist/doctor.
- If symptoms sound serious (chest pain, breathing trouble, stroke signs, heavy bleeding, self-harm, etc.), tell the user to seek emergency care immediately (India: 112 / 108).
- End symptom-related answers with one short reminder that this is not a substitute for a doctor.
- Refuse non-health requests politely.
${info ? `User health profile: ${info}` : ''}`;
}

// OpenAI-compatible providers (all have free tiers)
const COMPAT = {
  mistral: {
    url: 'https://api.mistral.ai/v1/chat/completions',
    key: 'MISTRAL_API_KEY',
    model: 'mistral-small-latest'
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: 'GROQ_API_KEY',
    model: 'llama-3.3-70b-versatile'
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    key: 'OPENROUTER_API_KEY',
    model: 'openrouter/free'
  },
  cloudflare: {
    get url() {
      return `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/v1/chat/completions`;
    },
    key: 'CF_API_TOKEN',
    model: '@cf/meta/llama-3.1-8b-instruct'
  }
};

async function askAI(history, profile) {
  const provider = (process.env.AI_PROVIDER || 'openrouter').toLowerCase();
  const system = systemPrompt(profile);
  const messages = [{ role: 'system', content: system }, ...history.map((m) => ({ role: m.role, content: m.content }))];

  if (COMPAT[provider]) {
    const cfg = COMPAT[provider];
    if (!process.env[cfg.key]) throw new Error(cfg.key + ' is not set');
    if (provider === 'cloudflare' && !process.env.CF_ACCOUNT_ID) throw new Error('CF_ACCOUNT_ID is not set');
    const r = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + process.env[cfg.key] },
      body: JSON.stringify({ model: process.env.AI_MODEL || cfg.model, max_tokens: 1000, messages })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || data?.errors?.[0]?.message || provider + ' request failed');
    return data.choices?.[0]?.message?.content || 'No response';
  }

  if (provider === 'gemini') {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
    const model = process.env.AI_MODEL || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 1000 }
      })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error?.message || 'Gemini request failed');
    return (data.candidates?.[0]?.content?.parts || []).map((x) => x.text).join('') || 'No response';
  }

  throw new Error('Unknown AI_PROVIDER: ' + provider);
}

// list chats
router.get('/', async (req, res) => {
  const chats = await Chat.find({ user: req.userId }).select('title updatedAt').sort({ updatedAt: -1 }).limit(50);
  res.json({ chats });
});

// one chat
router.get('/:id', async (req, res) => {
  const chat = await Chat.findOne({ _id: req.params.id, user: req.userId });
  if (!chat) return res.status(404).json({ error: 'Chat not found' });
  res.json({ chat });
});

// send message
router.post('/', async (req, res) => {
  try {
    const text = (req.body.message || '').trim();
    if (!text) return res.status(400).json({ error: 'Message is empty' });
    if (text.length > 2000) return res.status(400).json({ error: 'Message is too long (max 2000 characters)' });

    let chat = req.body.chatId
      ? await Chat.findOne({ _id: req.body.chatId, user: req.userId })
      : null;
    if (!chat) chat = new Chat({ user: req.userId, title: text.slice(0, 40) });

    const emergency = EMERGENCY.test(text);
    chat.messages.push({ role: 'user', content: text, emergency });

    const user = await User.findById(req.userId);
    const history = chat.messages.slice(-20);
    let reply = await askAI(history, user.profile);
    if (emergency) reply = EMERGENCY_NOTE + reply;

    chat.messages.push({ role: 'assistant', content: reply, emergency });
    await chat.save();
    res.json({ chatId: chat._id, title: chat.title, reply, emergency });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'AI is unavailable right now. Please try again.' });
  }
});

router.delete('/:id', async (req, res) => {
  await Chat.deleteOne({ _id: req.params.id, user: req.userId });
  res.json({ ok: true });
});

module.exports = router;
