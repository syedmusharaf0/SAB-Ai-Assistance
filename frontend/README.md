# SAB Assistant — Frontend

Premium enterprise banking chat UI for the SAB (Saudi Awwal Bank) Advanced RAG system.
Next.js 14 (App Router) + React 18 + TypeScript + Tailwind CSS 3.

> **Independent demonstration — not officially authorized by SAB.** The UI uses an
> Official SAB red/white/black identity with the SAB logo (الأول SAB) for this
> demonstration; trademark belongs to Saudi Awwal Bank and no official
> endorsement is implied. No other SAB brand assets are
> trademark assets are included. The demo badge is shown in the header and sidebar.

## Features

- ChatGPT-style layout: sidebar (new chat, conversation history, delete/clear all),
  main chat column, collapsible drawer on mobile.
- English / Arabic switcher with full RTL (`dir=rtl`, logical CSS properties,
  mirrored layout and icons) and fully translated UI. No suggested-question
  ("try asking") cards — clean welcome screen per Option A design.
- Suggested banking questions (accounts, cards, personal/home finance, fees,
  payments, complaints, branches) in EN and AR.
- Streaming answers over Server-Sent Events with typing indicator, Markdown +
  table rendering (`react-markdown` + `remark-gfm`), numbered clickable source
  citations (title + domain, open in new tab), copy button, thumbs up/down
  feedback wired to `POST /feedback`, grounded/cached/latency badges.
- Enter to send, Shift+Enter for newline, 2,000-character counter, stop button,
  error banner with retry, backend health indicator (polls `GET /health`).
- No hardcoded banking answers: every answer comes from the API. If the API is
  down, the UI shows a clear error and generates nothing.

## Backend contract

Base URL from `NEXT_PUBLIC_API_URL` (see `.env.example`, default `http://localhost:8000`).

| Endpoint | Use |
|---|---|
| `POST /session` `{language}` → `{session_id, access_token, user_id, language}` | Created lazily on first message |
| `POST /query` `{session_id, query, language, stream:true}` + `Authorization: Bearer …` | SSE events `token {text}`, `citations {citations:[{title,url,snippet,score}]}`, `done {answer, grounded, cached, latency_ms, message_id}`, `error {message}`; plain-JSON fallback supported |
| `GET /history/{session_id}` (Bearer) | Loaded when a conversation is opened |
| `DELETE /session/{session_id}` (Bearer) | Delete / clear conversations |
| `POST /feedback` `{session_id, message_id, rating: 1\|-1}` (Bearer) | Thumbs up/down |
| `GET /health` | Status indicator |

Session summaries (id + token + title) and finished messages are cached in
`localStorage` so history survives reloads. For a production deployment with real
authentication, move tokens to httpOnly cookies / a BFF instead of localStorage.

## Run locally

```bash
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL to the backend
npm install
npm run dev                  # http://localhost:3000
```

Verify:

```bash
npm run typecheck            # tsc --noEmit
npm run build                # production build
npm start
```

## Deploy (Render)

Create a Render **Web Service** from this directory (or use the repo root
`render.yaml` provided by the integration):

- Build command: `npm install && npm run build`
- Start command: `npm start` (start script binds `${PORT:-3000}`, as Render requires)
- Environment: `NEXT_PUBLIC_API_URL=https://<your-backend>.onrender.com`
  (must be set at **build time** — it is inlined into the client bundle)

Ensure the backend CORS allows the frontend origin.

## Structure

```
app/layout.tsx        Root layout, metadata
app/page.tsx          Chat page: session/state/streaming orchestration
app/globals.css       Tailwind + brand background/scrollbars
components/Sidebar.tsx      History drawer
components/MessageBubble.tsx Markdown message, copy/feedback
components/Citations.tsx    Numbered source chips
components/Composer.tsx     Input, char counter, send/stop
components/Welcome.tsx      Empty-state SAB welcome (logo, no suggestions)
lib/api.ts            Typed API client + SSE parser
lib/i18n.ts           EN/AR strings
```
