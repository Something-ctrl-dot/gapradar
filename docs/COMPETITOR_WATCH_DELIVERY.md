# Competitor Watch — Day 6 delivery

The local CLI delivers only a canonical synthetic Day 5 report. It recomputes the two built-in snapshots and compares imported reports with the deterministic baseline or validated Groq ordering. Imported AI metadata is not a signed provider receipt; retain the genuine CLI output. It does not accept customer survey files, arbitrary messages or arbitrary destinations. It makes no AI calls. Both channels retain the synthetic disclaimer and human-review requirement. Preview mode makes no network requests; sending requires explicit `send`, `ENABLE_COMPETITOR_DELIVERY=true` and credentials.

## Run locally

Terminal 1 stopped. Terminal 2 from the project root:

- `node --experimental-strip-types --test scripts/test-competitor-delivery.mjs` (12 mocked tests).
- `node --experimental-strip-types scripts/competitor-deliver.mjs preview slack` and `node --experimental-strip-types scripts/competitor-deliver.mjs preview notion` (dummy parent page ID in preview only).
- To deliver an AI-prioritised report, save a genuine Day 5 live CLI result outside the repository, then add `--report /absolute/path/report.json` to preview/send/status. Omitting the file uses the offline baseline. Do not fabricate or edit a report. Use the same report for both channels.

## Sandbox destinations

Slack: create a private test channel and a new app at https://api.slack.com/apps. Enable Incoming Webhooks and add a webhook for that channel. Notion: create a private ordinary parent page, create an internal connection with insert-content access, then connect it to that page. See https://api.slack.com/messaging/webhooks and https://www.notion.com/help/create-integrations-with-the-notion-api. Notion creates a child page using `POST /v1/pages` with a pinned `2026-03-11` API version. Use the parent page UUID (32 hexadecimal characters with optional UUID hyphens), not the full link or a database ID.

Store only on your machine in ignored `.env.local`: `ENABLE_COMPETITOR_DELIVERY=true`, `COMPETITOR_SLACK_WEBHOOK_URL`, `COMPETITOR_NOTION_TOKEN`, `COMPETITOR_NOTION_PARENT_PAGE_ID`. Never paste values into chat or commit them. Do not enable on the public deployment. Terminal 2: `node --env-file=.env.local --experimental-strip-types scripts/competitor-deliver.mjs send slack` and corresponding `send notion`. Add `--report` if using a reviewed live report. Confirm both destinations in the browser. `status slack` or `status notion` reads the journal without network calls. Set the delivery flag back to false after testing.

## Failure and replay semantics

Journal stored outside Git in `~/.gapradar-competitor-watch/deliveries`, one exclusive claim per channel and snapshot set. Reordering an AI report does not permit another send for the same snapshots. HTTP 200 with `ok` confirms Slack acceptance; a successful response with a valid Notion page ID confirms Notion acceptance. Ambiguous transport failure, malformed success or HTTP 5xx is uncertain; HTTP rejection is failed. A crash can leave pending. All recorded states block automatic retries. Reconcile failed/pending/uncertain attempts with the destination manually; do not delete the ledger or blindly resend. Local claims are not global exactly-once delivery; a scheduled runner needs durable shared state and reconciliation. No provider response bodies, tokens or webhook URLs are printed. No real delivery is claimed until tested in the user's accounts.

Run full existing application checks (371 Vitest + 7 Python tests, 36 generated pages at Day 5 baseline) as well as 12 separate Node delivery tests. No database migration, existing source/test change, package dependency or public UI change is required.
