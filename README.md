# MediMate – AI Healthcare Assistant

Full-stack app: **Node.js + Express**, **MongoDB Atlas (Mongoose)**, **JWT auth**, **Free AI API (Google Gemini / Groq)**, vanilla HTML/CSS/JS frontend (Express se serve hota hai, isliye Render par ek hi service chahiye).

## Features
- Register / Login (bcrypt + JWT)
- AI health chat (Hindi / English / Hinglish)
- Chat history MongoDB me save
- Health profile (age, allergies, conditions) se personalised answers
- Emergency keyword detection + warning (112 / 108)
- Rate limiting, Helmet security headers

## Local run
```bash
npm install
cp .env.example .env     # values bharein
npm run dev              # http://localhost:5000
```

## .env
| Key | Description |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Koi bhi lamba random string |
| `AI_PROVIDER` | `gemini` (default) ya `groq` |
| `GEMINI_API_KEY` | Free key: aistudio.google.com/apikey |
| `GROQ_API_KEY` | Free key (agar groq use karein): console.groq.com/keys |
| `AI_MODEL` | Optional model override |

## GitHub par push
```bash
git init
git add .
git commit -m "AI healthcare assistant"
git branch -M main
git remote add origin https://github.com/<username>/ai-healthcare-assistant.git
git push -u origin main
```
`.env` `.gitignore` me hai, push nahi hogi.

## Render par deploy
1. render.com → **New → Web Service** → GitHub repo select karein
2. Build Command: `npm install` | Start Command: `npm start`
3. **Environment** tab me `MONGODB_URI`, `JWT_SECRET`, `AI_PROVIDER`, `GEMINI_API_KEY` add karein
4. **MongoDB Atlas → Network Access** me `0.0.0.0/0` allow karein (Render ke IPs change hote hain)
5. Deploy. Health check: `/api/health`

> Disclaimer: Yeh app sirf general health information deta hai, medical diagnosis ya treatment nahi.
