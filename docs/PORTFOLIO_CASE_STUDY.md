# GapRadar — Portfolio case study

**Role:** Solo project owner and AI-assisted builder | MBA marketing portfolio
**Category:** Indian healthy snacks | **Development checkpoint:** December 2026
**Live demo:** https://gapradar-neon.vercel.app
**Repository:** https://github.com/Something-ctrl-dot/gapradar

## Executive summary

GapRadar is a marketing intelligence application designed to convert fragmented multilingual customer reviews into transparent opportunity hypotheses. It combines review cleaning, historical AI classification, competitive comparisons, deterministic gap scoring, source retrieval, and an AI strategy workflow with critique and approval safeguards. A credential-free public version demonstrates genuine recorded AI results alongside interactive browser-based tools.

The application previously contained ten public modules; the separate synthetic survey dashboard adds an eleventh. At the later local verification checkpoint (13 December 2026, commit `b9a9cdf`), 306 automated tests passed, four initial HTML routes exposed meaningful recorded summaries without JavaScript, and fourteen protected API operations returned HTTP 403. The earlier Day 12/13 checkpoint recorded 33 passing local production HTTP checks and 33 passing cloud HTTP checks on Vercel Hobby. The later deployment has not been independently reverified. These are engineering results, not business performance or user adoption metrics.

### Survey analytics demonstration

A separate explicitly synthetic survey dataset exercises consent/eligibility screening, shared-code review and offline structured analysis. The fixture contains 60 submissions, 55 eligible, 2 held and 53 usable. The public dashboard displays aggregate counts and denominators only. This is not a completed primary research study or market validation. Free-text labelling and a genuine local-only primary research workflow remain outstanding.

## 1. Business problem

A small healthy-snack brand may receive feedback in English, Hindi and Hinglish across several channels. Simple star ratings and sentiment summaries do not reveal which product problems matter, how competitors are affected, or which marketing initiatives should be investigated. A brand needs a traceable decision process: what customers appear to need, how the evidence was scored, and what must be validated before acting.

The intended user is a small D2C brand founder or marketing analyst. This target-user definition is a design hypothesis, not a validated customer segment. No market interviews or commercial adoption are claimed.

## 2. Product and value proposition

GapRadar supports four decision stages: prepare and classify review evidence; compare brands and prioritise unmet needs; retrieve source evidence; and formulate marketing experiments with critical review. Supporting tools cover hypothetical ROI, persona hypotheses, search-interest trends, alternative data and AI answer visibility (GEO).

Its distinguishing design choice is separating model-generated interpretation from deterministic calculation and approval. AI may suggest ideas, but the numerical opportunity score is calculated in code and proposals cannot bypass the local approval process.

## 3. Data and methodology

The synthetic dataset consists of 180 records for three fictional brands, evenly distributed across English, Hindi and Hinglish. There are 141 distinct normalised texts, with 39 excess repeated texts. Related translations further limit independence. The historical run processed 180 records; 168 passed schema validation and 156 passed the stricter public source-evidence checks. Twelve schema failures and twelve additional evidence failures were excluded. Thus, the coverage figure is 86.7% (156/180), not classification accuracy.

The accepted data includes 93 complaint or wish records. Counts reflect synthetic records, not unique actual customers. The product does not claim that Indian consumers have demonstrated the depicted market gaps.

### Weighted gap framework

Default scoring weights: frequency 30%, frustration 25%, competitor weakness 25%, brand fit 20%. Frequency represents prevalence of theme-related unmet needs; frustration is severity; competitor weakness compares unmet versus positive evidence; and brand fit depends on explicit user-assessed criteria. The factors are normalised to 0–100 and combined as a weighted sum. Eligibility thresholds can prevent ranking when the underlying evidence is insufficient. Brand fit is a scenario assumption rather than a measured capability. The evidence-only score excludes fit and renormalises the three remaining weights. The current default is at least five relevant records per competitor, adjustable from three to sixty. Sample sizes and a descriptive sample-support label are shown, not statistical confidence.

### Current public evidence-only baseline

| Theme | Evidence-only score / 100 | Unmet-need records | Relevant competitor records (B / C) |
| --- | ---: | ---: | ---: |
| Availability | 54.81 | 26 | 6 / 12 |
| Packaging | 53.31 | 23 | 13 / 8 |
| Quantity | 44.10 | 16 | 5 / 8 |

Sample Brand A, all languages, default weights and minimum of five. Three of eight unmet themes are eligible; all three have limited sample support. This summary is available in the initial production HTML, alongside interactive controls after JavaScript loads.

### Example: freshness retention

The public sample contains freshness-related complaints for Sample Brand B and positive freshness feedback for other brands. A historical hypothetical Sample Brand A scenario, with all four brand-fit criteria marked yes and a stated rationale, produced a score of 49.91 using the original default weights and legacy minimum of three relevant records per competitor. This was low priority. Under the current default minimum of five, freshness is unranked because Sample Brand C has only three relevant records. A local integration test confirmed that agent validation rejects freshness when the stricter threshold is saved. Neither scenario establishes that a real brand should launch a product. A reasonable marketing hypothesis would be to investigate packaging and crunch retention before promising improved freshness.

## 4. AI and retrieval architecture

A Next.js/TypeScript application coordinates CSV validation, multilingual classification through Gemini and Groq, and storage in Supabase/PostgreSQL. Zod enforces structured outputs. A separate scoring engine computes opportunity priorities. A multilingual MiniLM embedding model and pgvector support local semantic retrieval. LangGraph.js coordinates an Analyst, Strategist, Critic, one permitted revision and a human approval gate.

The production demo separates recorded data from privileged execution. It does not require database credentials or provider keys; it provides interactive scoring, filters and keyword search, while recorded retrieval and strategy results are explicitly labelled. This approach trades live generation on the public site for a reproducible, low-cost portfolio experience.

## 5. A real failure that shaped the design

The recorded freshness strategy proposed marketing, sales and offer actions. The first Critic flagged an unsupported 10% uplift target. After revision, the second Critic flagged an unsupported return-rate threshold below 5%, plus conversion above 2% and repeat purchase above 10%. The workflow was blocked after the allowed revision. No approval was granted.

Retrospective inspection also found an unverified 48-hour crunch-retention claim and a demographic hypothesis not supported by review data. Positive freshness feedback had not been adequately incorporated as counter-evidence. These weaknesses are shown separately from the historical Critic output. The proposal values are unverified targets, not pilot results, and the critique is not proof that every AI error was caught.

The lesson: source-linked AI can still generate unsupported business claims. Structured validation, deterministic safeguards and human review are necessary, and further adversarial testing remains important.

## 6. Results and verification

| Measure | Verified project checkpoint | Interpretation |
| --- | ---: | --- |
| Synthetic review records | 180 | Dataset size, not real customers |
| Accepted historical AI labels | 156 | Evidence/schema acceptance |
| Coverage | 86.7% | Accepted records / total records, not accuracy |
| Unmet-need records | 93 | Accepted complaints/wishes |
| Recorded semantic searches | 5 | Selected illustrative examples |
| Recorded retrieval positions | 25 | 18 distinct IDs, not independent observations |
| Public modules | 10 | Implemented modules; full UI regression pending |
| Automated tests (Day 12/13) | 275/275 | 29 test files passed |
| Automated tests (13 December 2026) | 306/306 | 30 test files passed; lint, TypeScript and build passed |
| Later local production HTTP checks | 18/18 | 4 raw HTML summaries and 14 protected API operations |
| Local production HTTP checks | 33/33 | 19 page requests, 14 protected API operations |
| Cloud HTTP checks | 33/33 | Same checks against deployed domain |
| Protected operations | 14/14 | HTTP 403 in each tested production environment |
| Credential scan | 171 files, 0 matches | Pattern-based scan, not complete secret detection |

Deployment: Vercel Hobby; no live AI or database credentials are required by the public build. The screenshot reported a 56-second initial production deployment, which is an observation of that particular deployment, not an ongoing performance guarantee.

## 7. Marketing application: how to use the findings

A product marketer could use the dashboard to identify candidate problems, adjust gap-scoring weights to reflect strategy, inspect the underlying reviews and build a pilot proposal. For a freshness hypothesis, a controlled comparison of current versus candidate packaging could assess perceived crunch retention and complaints. Commercial review would require baseline return rates, incremental packaging cost, achievable contribution margin and suitable sample size. Only then should measurable success criteria be established.

The ROI tool models how different order volumes, unit economics and marketing costs change hypothetical profit. It cannot predict real conversion uplift from the synthetic dataset. No realised revenue, cost savings, customer acquisition improvement or measured ROI is claimed.

## 8. Limitations and roadmap

Formal beta testing is planned for 10–15 participants; no participant count, usability rating or task-completion result is claimed yet. The 100-review accuracy scorecard infrastructure is implemented, including per-field, language and recorded model attribution metrics. The last observed human-label progress was 3/100; accuracy measurement remains incomplete. Prior exposure to predictions and translated review similarities may limit independence. Browser-level interaction verification and live adversarial model testing are also incomplete. HTTP success is not proof that every interaction works or that the system is secure against all threats.

The next validation steps are to collect genuine user feedback, complete a documented human benchmark, secure authorised representative customer feedback, and test prospective marketing hypotheses with a real business pilot.

## 9. My contribution and learning

As the solo project owner, I defined the marketing problem, narrowed scope, designed the gap-scoring logic, coordinated AI-assisted implementation, configured local services, executed tests, reviewed evidence and deployed the application. I used AI coding assistance rather than claiming to have manually authored every line. The key learning was how to translate qualitative consumer insights into transparent, testable marketing decisions while managing model uncertainty, data quality and deployment constraints.

## Evidence register

- Public demo: https://gapradar-neon.vercel.app
- Day 12 code checkpoint: https://github.com/Something-ctrl-dot/gapradar/commit/3d34e5111806c58ad91028713c4fadaf6dd2c889
- Later local verification checkpoint: https://github.com/Something-ctrl-dot/gapradar/commit/b9a9cdf
- Historical classifications: `src/data/demo-snapshot.json`
- Recorded agent outputs: `src/data/demo-agent.json`
- Recorded retrievals: `src/data/demo-rag.json`
- Calculation engine: `src/lib/gaps/scoring.ts`
- Tests: `src/lib/__tests__/`
- Historical test counts, credential scan and cloud results: observed terminal logs from the Day 12 and Day 13 verification sessions.
- Later test counts, scoring integration and initial HTML results: observed terminal logs from the Step 1–3 verification sessions on 13 December 2026.
