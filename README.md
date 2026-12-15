# nova AI

nova AI helps freelancers, agencies, and studios spot scope creep before it turns into unpaid work. It compares a new client request against an agreed Statement of Work (SOW), identifies the likely contract clause in play, estimates the extra effort, and drafts a professional response.

## AI-friendly project description

Use the following description when an AI assistant needs context about this repository:

> nova AI is a Next.js 15 + TypeScript web application that evaluates whether a new client request is inside or outside an existing Statement of Work. The user uploads a PDF or DOCX agreement or pastes the contract text, enters the new ask, and the API extracts the document text, sends it to OpenRouter (fastest free model first, with automatic failover), validates the structured JSON response, and returns the assessment to the browser. Nothing is stored on the server; history stays in the browser. The result includes a scope-creep boolean, LOW/MEDIUM/HIGH risk level, cited clause, plain-language analysis, estimated extra hours, and a suggested email response. The app runs on Node.js and is designed for deployment to Vercel.

## Product workflow

1. Open the landing page at `/` and choose **Open analyzer**.
2. On `/dashboard`, upload a readable PDF or DOCX SOW up to 10 MB or paste the contract text.
3. Paste the incoming request from email, Slack, WhatsApp, or another client channel.
4. Choose **Check my request** or **Evaluate scope**.
5. Review the scope decision, risk level, cited clause, reasoning, estimated extra hours, and suggested reply.
6. Copy the suggested response or download a plain-text summary.

The analyzer also includes a sample case so the workflow can be tested without a real contract.

## Services 
OpenRouter (free models)
Vercel (hosting)
Node.js
git

## Architecture

```mermaid
flowchart LR
    Browser[User browser] --> Pages[Next.js app<br/>/ and /dashboard]
    Pages --> API[POST /api/analyze<br/>Node.js runtime]
    API --> Extract[unpdf + mammoth<br/>extract text]
    API --> OR[OpenRouter<br/>fastest free model + failover]
    OR --> Validate[Parse and validate JSON]
    Validate --> API
    API --> Browser
```

### Components and responsibilities

- `app/page.tsx`: landing page and onboarding flow.
- `app/dashboard/page.tsx`: dashboard shell and navigation.
- `app/dashboard/analyzer.tsx`: client-side form state, file selection, API submission, result rendering, clipboard copy, download, and user-facing validation.
- `app/api/analyze/route.ts`: server-side analysis workflow. It validates inputs, extracts text from PDF/DOCX files, calls OpenRouter, validates and normalizes the model output, and returns JSON.
- `lib/ai.ts`: OpenRouter client with fastest-first free-model routing, failover, and a total time budget.
- `app/globals.css`: visual design tokens, layout utilities, and shared styling.

### Request and response contract

`POST /api/analyze` accepts `multipart/form-data` with:

- `contractFile`: optional PDF or DOCX file, maximum 10 MB.
- `contractText`: optional pasted SOW text, maximum 120,000 characters.
- `clientRequest`: required incoming request, maximum 8,000 characters.

The response is JSON with this shape:

```json
{
  "isScopeCreep": true,
  "riskLevel": "HIGH",
  "violatedClause": "Relevant SOW language",
  "analysis": "Why the request changes the agreed scope",
  "estimatedExtraHours": 24,
  "suggestedEmailResponse": "A professional reply to the client"
}
```

The server rejects missing or oversized inputs, unsupported files, unreadable files without fallback text, malformed model output, invalid risk values, and invalid effort estimates. The prompt is intentionally conservative: missing detail alone is not treated as proof of scope creep.

## Architecture and data flow

- The Next.js app runs on Vercel as a serverless Node.js function (`runtime = "nodejs"`, `maxDuration = 60`).
- The route extracts text from the PDF/DOCX, then calls OpenRouter's Chat Completions API. Free models are tried fastest first and the next one is used on a rate limit, outage, empty or malformed answer.
- Contracts are processed in memory and are not stored. Analysis history lives in the user's browser (`localStorage`).
- The API key stays on the server (environment variable). No credentials are placed in browser code.

## Local setup

Prerequisites: Node.js 20+ (recommended: 22 LTS) and a free OpenRouter API key from https://openrouter.ai/keys.

1. Copy `.env.example` to `.env.local` and set `OPENROUTER_API_KEY`.
2. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Useful additional commands are `npm run build`, `npm start`, and `npm run lint`.

Environment variables:

```text
OPENROUTER_API_KEY=your_key            # required
OPENROUTER_MODEL_ID=nvidia/nemotron-3.5-super-vl:free   # optional preferred model
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app          # optional
```

## Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New > Project** and import the repository (the Next.js preset is detected automatically).
3. Under **Environment Variables**, add `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL_ID`, `NEXT_PUBLIC_APP_URL`).
4. Deploy. Add authentication and rate limiting before exposing the app to real client documents.

Or with the CLI: `npx vercel` then `npx vercel --prod`.

## Current boundaries

- The application performs analysis on demand and stores nothing on the server; history is per-browser only.
- It supports PDF and DOCX uploads plus pasted text; it is not a full OCR pipeline for scanned images.
- The model output is advisory and should be reviewed by a human before sending a client response or approving a change order.
- Free OpenRouter models have rate limits and change over time; the app fails over automatically but can still return a \"models are busy\" error.
