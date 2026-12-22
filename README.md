# AegisTrace

**AegisTrace** is a developer-first AI Gateway, deterministic Guardrails runtime, and Agent Observability platform built on **Node.js + Express + Drizzle ORM + Neon** (`backend/`) and **Next.js App Router + Tailwind CSS + Recharts** (`frontend/`).

---

## Architecture

```text
┌─────────────────────────────┐         1-line baseURL change         ┌────────────────────────────────────────┐
│  AI Agents / OpenAI SDK /   │ ────────────────────────────────────▶ │        AegisTrace Gateway API          │
│  Python / LangChain / cURL  │  POST /api/v1/gateway/:id/v1/chat/... │   (Express 5 + TypeScript + Zod)       │
└─────────────────────────────┘                                       │                                        │
                                                                      │  1. Prompt Injection & Jailbreak Score │
                                                                      │  2. PII & Secret Auto-Redaction        │
                                                                      │  3. Upstream Proxy or Free Mock LLM    │
                                                                      │  4. Tool-Call Firewall & Loop Detector │
                                                                      │  5. FinOps Cost & Trace Persistence    │
                                                                      └───────────────────┬────────────────────┘
                                                                                          │
                       ┌──────────────────────────────────────────────────────────────────┼───────────────────────────────────┐
                       ▼                                                                  ▼                                   ▼
         ┌───────────────────────────┐                                     ┌──────────────────────────┐        ┌──────────────────────────┐
         │   Neon Lakebase Postgres  │                                     │   Neon Object Storage    │        │    Neon Realtime / AI    │
         │   (Drizzle ORM + HTTP)    │                                     │   (S3 `uploads` bucket)  │        │    Gateway / Functions   │
         └─────────────┬─────────────┘                                     └──────────────────────────┘        └──────────────────────────┘
                       │
                       ▼
         ┌───────────────────────────┐
         │   AegisTrace Dashboard    │
         │   Next.js 15 App Router   │
         │   • Overview & Charts     │
         │   • Connect Gateway       │
         │   • Live Traces + Advisor │
         │   • Policies & Guardrails │
         │   • Red-Team Sandbox      │
         └───────────────────────────┘
```

### Monorepo Layout

- `backend/` — Feature-Driven Express + TypeScript API:
  - `src/features/auth/` — JWT signup/login/me + automatic workspace, `gatewayId`, API key, and default policy provisioning + key regeneration
  - `src/features/guardrails/` — Deterministic prompt injection scoring, PII/secret redaction, SQL/path-traversal tool firewall, and session infinite-loop detection
  - `src/features/gateway/` — OpenAI-compatible `/api/v1/gateway/:gatewayId/v1/chat/completions` proxy with free mock mode when `x-upstream-api-key` is omitted
  - `src/features/policies/` — `GET`/`PATCH /api/v1/policies`
  - `src/features/traces/` — `GET /api/v1/traces`, `GET /api/v1/traces/:id`, and `GET /api/v1/overview/metrics`
  - `src/features/simulator/` — `POST /api/v1/simulator/run` (6 realistic security & FinOps scenarios)
  - `src/features/advisor/` — `POST /api/v1/advisor/analyze/:traceId` (Neon AI Gateway / OpenAI / Gemini + deterministic rule-based engineering fallback)
  - `src/features/storage/`, `src/features/realtime/`, `src/features/neon/` — Neon Object Storage, Realtime sealed queries, and live service status
- `frontend/` — Next.js App Router dashboard with Linear/Vercel dark design system (`#09090B` / `#111113` / `#27272A`, `Inter` + `JetBrains Mono`).

---

## 1-Line `baseURL` Integration

Replace your OpenAI SDK `baseURL` with your workspace gateway URL from **Connect Gateway**:

```ts
import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY, // optional in mock mode
  baseURL: 'https://your-backend.up.railway.app/api/v1/gateway/ag_xxxxxxxxxxxx/v1',
  defaultHeaders: {
    'x-aegis-api-key': 'aegis_live_...',
    'x-upstream-api-key': process.env.OPENAI_API_KEY ?? '',
  },
});
```

---

## Local Development & Neon Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Provision Neon services** (Postgres, Auth, Object Storage, Functions, AI Gateway, Realtime):
   ```bash
   neon init -y --services postgres,auth,ai-gateway,object-storage,functions,realtime
   neon deploy
   ```
   This pulls branch credentials into `.env.local`. Add `JWT_SECRET` (at least 32 characters) in `backend/.env` (see `backend/.env.example`).

3. **Push Drizzle schema to Neon**:
   ```bash
   npm run db:push
   ```

4. **Start backend & frontend**:
   ```bash
   # Terminal 1 (http://localhost:4000)
   npm run dev:backend

   # Terminal 2 (http://localhost:3000)
   npm run dev:frontend
   ```

---

## Environment Variables

### Backend (`backend/.env` or Railway Variables)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon pooled (`-pooler`) Postgres connection string |
| `DATABASE_URL_UNPOOLED` | Recommended | Neon direct Postgres connection string for Drizzle migrations |
| `JWT_SECRET` | Yes | Secret key (≥ 32 chars) used to sign dashboard JWT tokens |
| `JWT_EXPIRES_IN` | No | JWT expiry (default: `7d`) |
| `PORT` | No | Express port (default: `4000`, Railway injects `PORT` automatically) |
| `CORS_ORIGIN` | Yes (prod) | Comma-separated allowed frontend origins (e.g. `https://aegistrace.vercel.app`) |
| `DEFAULT_UPSTREAM_BASE_URL` | No | Default upstream LLM base URL (`https://api.openai.com/v1`) |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | No | Optional LLM keys for dynamic AI Advisor reports (falls back to rule-based engine) |
| `NEON_AI_GATEWAY_BASE_URL` / `NEON_AI_GATEWAY_TOKEN` | No | Auto-populated by `neon deploy` for Neon AI Gateway |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | No | Auto-populated by `neon deploy` for Neon Object Storage |
| `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET` | No | Auto-populated by `neon deploy` for Neon Realtime |

### Frontend (`frontend/.env.local` or Vercel Environment Variables)

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Yes | Deployed backend base URL (e.g. `https://aegistrace-api.up.railway.app`) |

---

## Production Deployment

### 1. Deploy Backend to Railway (`backend/`)
1. Create a new Railway project from this GitHub repository.
2. Set **Root Directory** to `backend` (or configure monorepo build from root):
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm run start`
3. Add the Backend environment variables listed above (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `JWT_SECRET`, `CORS_ORIGIN=https://<your-vercel-domain>`).
4. Verify health at `GET https://<your-railway-domain>/health`.

### 2. Deploy Frontend to Vercel (`frontend/`)
1. Import this GitHub repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Add environment variable:
   - `NEXT_PUBLIC_API_URL=https://<your-railway-domain>`
4. Deploy — Vercel automatically builds Next.js App Router and serves the dashboard.
5. Update `CORS_ORIGIN` in Railway to include your production Vercel URL.
