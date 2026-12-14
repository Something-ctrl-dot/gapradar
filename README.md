# GapRadar — Marketing Intelligence

**Discover what customers want but brands are not delivering.**

GapRadar is an AI-assisted marketing intelligence application for identifying unmet customer needs, comparing fictional competitors and developing evidence-linked marketing, sales and promotional hypotheses in the Indian healthy-snacks category.

[Live demonstration](https://gapradar-neon.vercel.app) · [Source repository](https://github.com/Something-ctrl-dot/gapradar)

> The public site is a portfolio demonstration using synthetic data and genuine previously recorded AI outputs. It does not perform live AI generation, semantic retrieval or database writes. Interactive analysis, gap scoring, keyword search and browser-based planning tools remain available. No login is required for the public production domain.

## Why GapRadar?

Customer feedback is often fragmented across languages, product attributes and brands. A marketing team needs more than sentiment summaries: it needs evidence of unmet needs, a transparent way to prioritise them, and a controlled process for turning them into hypotheses that can be tested. GapRadar connects these steps while preserving source reviews and making uncertainty visible.

## Demonstration modules

| Module | What it does in the public application |
| --- | --- |
| [Upload Reviews](https://gapradar-neon.vercel.app/upload) | Clean CSV inputs, validate fields, flag duplicates, redact common PII patterns and export cleaned data in the browser. |
| [Dashboard](https://gapradar-neon.vercel.app/dashboard) | Explore historical AI labels, sentiment, complaint rates, themes and brand comparisons with interactive filters. |
| [Survey Research](https://gapradar-neon.vercel.app/research) | Explore an offline-calculated synthetic survey aggregate, with response counts and denominators. |
| [Gap Finder](https://gapradar-neon.vercel.app/gaps) | Recalculate opportunity scores using configurable weights, evidence filters and explicit brand-fit assumptions. |
| [Evidence Explorer](https://gapradar-neon.vercel.app/rag) | Inspect five recorded multilingual semantic searches and run new literal keyword searches over accepted records. |
| [AI Agents](https://gapradar-neon.vercel.app/agents) | Inspect recorded Analyst, Strategist, Critic and revision outputs, including an actual blocked recommendation workflow. |
| [Customer Personas](https://gapradar-neon.vercel.app/personas) | Construct evidence-linked customer hypotheses, not verified demographic profiles. |
| [GEO Analyser](https://gapradar-neon.vercel.app/geo) | Compare brand visibility in supplied AI answers using literal mentions and manual annotations. |
| [Marketing ROI](https://gapradar-neon.vercel.app/roi) | Calculate hypothetical incremental contribution, break-even orders and campaign ROI from user-supplied assumptions. |
| [Search Trends](https://gapradar-neon.vercel.app/trends) | Explore imported normalised search-interest CSV data; distinguish relative interest from absolute volume. |
| [Alternative Data](https://gapradar-neon.vercel.app/scout) | Maintain a browser-based register of external evidence and research hypotheses. |

The local research workspace additionally supports live AI classification, manual labelling, an accuracy scorecard, live vector retrieval and the agent workflow with approval controls. These privileged capabilities are restricted to local execution; the public version does not simulate live AI responses.

### Separate survey demonstration

The survey fixture is explicitly synthetic: 60 submissions, 55 eligible, 2 held for manual review, and 53 usable. The offline Python script `scripts/research-analytics.py` accepts only the labelled synthetic questionnaire schema and emits aggregate JSON. The public `/research` route reads that recorded aggregate, not individual survey rows. No real responses are bundled, no free-text labels have been inferred, and no new AI calls are made. Genuine primary research requires a separately validated local-only workflow and disclosure review. The survey data does not enter the review classification, Gap Finder or agent workflows.

## Architecture

```mermaid
flowchart TD
  A[Review CSV] --> B[Validation, redaction and duplicate checks]
  B --> C[Local multilingual AI classification]
  C --> D[Supabase: source reviews and saved labels]
  D --> E[Dashboard and deterministic Gap Finder]
  D --> F[Multilingual embeddings and pgvector retrieval]
  E --> G[Analyst]
  F --> G
  G --> H[Strategist]
  H --> I[Critic]
  I -->|Revision required, one attempt allowed| H
  I -->|Eligible for approval| J[Human review]
  I -->|Unresolved or critical issues| K[Blocked]
  D --> L[Validated recorded snapshot]
  F --> M[Recorded retrieval examples]
  I --> N[Recorded agent workflow]
  L --> O[Public Vercel demo]
  M --> O
  N --> O
```

The diagram describes the local workflow and the separate public deployment boundary. The public demo does not connect to the private database or invoke the model providers.

## Technology stack

| Layer | Implementation |
| --- | --- |
| Application | Next.js App Router, TypeScript, React, Tailwind CSS |
| Analytics | Recharts, deterministic TypeScript calculations |
| Data processing | CSV parsing, Zod validation, duplicate detection, pattern-based PII redaction |
| Persistence | Supabase/PostgreSQL, row-level security, atomic batch persistence |
| AI classification | Gemini and Groq provider abstraction, validation, cache, retry/fallback handling |
| Agent orchestration | LangGraph.js, structured outputs, critique and human approval safeguards |
| Retrieval | Multilingual MiniLM embeddings via Hugging Face Transformers.js, 384 dimensions, pgvector |
| Verification | Vitest, ESLint, TypeScript checks, local and cloud HTTP smoke tests |
| Hosting | GitHub and Vercel Hobby; no private credentials required for the public build |

## Evidence and scoring methodology

### Data and validation

The dataset contains 180 synthetic review records: 60 per fictional brand and 60 per language (English, Hindi and Hinglish). Each brand-language combination has 20 records. There are 141 distinct normalised review texts and 39 excess repeated texts. Similar and translated records may also be related, so they cannot be treated as independent real customers.

The historical classification run processed all 180 records. Of these, 168 passed the schema check. The stricter public validation accepted 156 records after source-evidence checks and excluded 24 (12 schema failures and 12 further evidence failures). Public coverage is 156/180 = 86.7%. This is **validation coverage, not model accuracy**. The dashboard identifies 93 complaint/wish records among the accepted labels, not 93 independently observed customers.

### Opportunity scoring

Default weights are configurable and must sum to 100. The deterministic scoring engine is implemented in `src/lib/gaps/scoring.ts`.

| Factor | Weight | Operational definition |
| --- | ---: | --- |
| Frequency | 30% | Average across brands of the share of valid classified records that express an unmet need for the theme. |
| Frustration | 25% | Mean severity of theme-specific unmet needs, using mild = 33, moderate = 67 and severe = 100. |
| Competitor weakness | 25% | Mean unmet-needs share among relevant unmet/praise records for the two competing brands. |
| Brand fit | 20% | Four explicit user-assessed fit criteria; rationale and assumptions are required in the public calculator. |

The full score is the weighted sum of the four 0–100 components. The evidence-only score excludes brand fit and divides the weighted evidence components by their combined weight. It can be calculated before the four subjective fit decisions are completed. Scores are withheld if minimum evidence requirements fail; evidence-only scores are also withheld if all evidence weights are zero. The default minimum is now five relevant records per competitor (configurable from 3 to 60); the legacy minimum of three remains available for comparison. Each factor exposes its supporting sample size. The confidence label describes sample support, not statistical confidence. Scores are prioritisation hypotheses rather than validated forecasts of market demand or profitability.

In the public baseline for Sample Brand A across all languages, three of eight unmet themes meet the default evidence requirements: availability (54.81), packaging (53.31) and quantity (44.10). All have limited sample support. These are evidence-only scores, not full commercial rankings. The server-rendered Dashboard and Gap Finder summaries expose these recorded results without JavaScript and remain fixed when interactive settings change.

### Human accuracy benchmark

A 100-record cohort of distinct normalised review texts is prepared for manual labelling, with language and brand coverage. The scorecard supports per-field, language and recorded model attribution metrics, with strict source-excerpt evaluation. At the last observed checkpoint, 3/100 human labels were saved; no completed accuracy score is claimed. The cohort is synthetic, with potentially related translations and prior exposure to predictions.

### Retrieval and strategy safeguards

Local retrieval uses `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (revision `2c4055b`, q8, mean pooling) with a vector index. The public demo preserves five real recorded searches, 25 result positions and 18 distinct retrieved review IDs. Similarity scores indicate semantic closeness, not correctness. A result can match the broad theme without precisely answering the query.

The recorded freshness workflow includes five AI stages, three original proposals, three revised proposals and 11 referenced review IDs. The Critic requested revision twice, so approval was blocked. A separate retrospective review highlights unsupported numerical targets, product claims and omitted counter-evidence. This is an intentional demonstration of the observed failure and safeguards, not a claim that every AI error is caught.

## Run locally

Prerequisites: Node.js and npm. The development environment used Node.js 24.18.0. Use only synthetic or authorised, non-sensitive data. Do not commit credentials.

**Terminal 2 (Command):**

```bash
git clone https://github.com/Something-ctrl-dot/gapradar.git
cd gapradar
npm ci
```

**Terminal 1 (Server), in the repository directory:**

```bash
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open `http://localhost:3000/demo` in a browser to preview the recorded demo. The public demo routes do not require API keys. In development, shared browser tools may switch back to local navigation; production uses public navigation consistently.

For a credential-free production build, use a clean checkout without `.env*` files or inherited provider credentials.

**Terminal 2 (Command), with the development server stopped:**

```bash
npm run build
```

**Terminal 1 (Server):**

```bash
npm run start -- --hostname 127.0.0.1 --port 3000
```

Open `http://localhost:3000` to see the production version.

### Optional private research workspace

Live research features require separate configuration: a Supabase project, applicable migrations, authorised seeded review data, and valid provider credentials. The local RAG workflow also needs its embedding index and model cache. Do not enable live services simply to view the demo. This README does not provide a complete fresh-database provisioning procedure.

Local configuration uses `.env.local` (ignored by Git), with variables such as `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `ENABLE_DATABASE` and `ENABLE_LIVE_AI`. Keep real values out of public code and Vercel. Provider quotas and configuration determine local availability. Existing project scripts and migrations are under `scripts/` and `supabase/migrations/`.

## Verification record

| Check | Observed result at the Day 12/13 checkpoint |
| --- | --- |
| Automated tests | 275/275 passed across 29 test files |
| ESLint and TypeScript | Passed |
| Credential-free production build | Passed |
| Local production HTTP checks | 33/33 passed (19 pages, 14 protected operations) |
| Deployed production HTTP checks | 33/33 passed (same checks on Vercel) |
| Protected API operations | All 14 tested operations returned HTTP 403 in both production environments |
| Credential pattern scan | 171 text files scanned; zero matching patterns |
| Source checkpoint | `3d34e5111806c58ad91028713c4fadaf6dd2c889` |

### Later local verification — 13 December 2026

| Check | Observed result |
| --- | --- |
| Automated tests | 306/306 across 30 test files |
| ESLint, TypeScript and production build | Passed (34/34 static pages generated) |
| Step 2 local database integration | Saved competitor minimum of five persisted; agent input validation rejected freshness; no new generative AI calls |
| Step 3 local production raw HTML | 4/4 Dashboard and Gap Finder routes contained meaningful summaries without executing JavaScript |
| Step 3 protected API operations | 14/14 returned HTTP 403 (local production) |
| Source checkpoint | `b9a9cdf` |

The Day 12/13 cloud checks above are historical; the later commits have not been independently reverified on the deployed domain. Screenshots confirmed initial summary rendering, not every filter interaction.

These are recorded development and smoke-test results, not a security certification or comprehensive UI test. The credential scan was pattern-based, not proof of the absence of every possible secret. Independent model accuracy measurement and formal beta testing are outstanding.

**Terminal 2 (Command), for repository tests:**

```bash
npx eslint . --max-warnings=0
npx tsc --noEmit
npx vitest run
```

## Repository guide

| Path | Purpose |
| --- | --- |
| `src/app/` | Application routes and browser interfaces |
| `src/app/api/` | Local-only API handlers |
| `src/app/demo/` | Recorded demo pages and public homepage |
| `src/lib/ai/` | AI classification, validation and persistence |
| `src/lib/gaps/` | Deterministic opportunity scoring |
| `src/lib/agents/` | Agent workflow, critique and recovery |
| `src/lib/rag/` | Retrieval contracts and evidence checks |
| `src/lib/demo/` | Recorded-data validation and public navigation |
| `src/data/` | Synthetic and recorded demo snapshots |
| `src/lib/__tests__/` | Automated tests |
| `scripts/`, `supabase/migrations/` | Local utilities and database changes |

## Limitations and next steps

- Synthetic data does not establish customer demand, market share, demographic segments or business ROI.
- Evidence and schema validation cannot replace independent human accuracy assessment.
- Recorded public semantic retrieval and strategy outputs are not live AI generation. Public keyword search and deterministic scoring are interactive.
- Repeated and translated reviews can inflate apparent evidence strength; the dataset intentionally preserves brand attribution and flags text repetition.
- Pattern-based redaction is not guaranteed anonymisation. Only use synthetic or authorised non-sensitive data.
- ROI outputs, personas and strategy proposals are hypotheses and scenario calculations, not business outcomes.
- Formal beta feedback, the independent 100-record manual evaluation, additional adversarial model testing and broader browser-level regression testing remain next steps.

Built as a solo, AI-assisted MBA marketing portfolio project, connecting marketing research, analytics and responsible AI implementation.
