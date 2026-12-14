# Competitor Watch — Day 4

The `/competitors` page is a server-rendered, credential-free demonstration. It computes the model directly from the same two canonical synthetic fixtures used by the verified local and database commands. It does not query Supabase, fetch real competitor websites, read local survey files, use AI or schedule work. The JSON download is a client-side export of that model, including the synthetic observation records and evidence IDs. Source permissions come from the existing register; no candidate brand is enabled for live collection.

The editorial presentation is scoped to this page (not a global UI redesign). Warm paper, dark ink, one action accent, Source Serif 4 headings and the existing Geist body font, table-based pricing, directly labelled monochrome bars with a shared zero baseline, and wrapped evidence links. The current shared navigation remains unchanged apart from adding the module. Navigation count assertions are updated for the new public and local entry; existing logic and tests otherwise remain unchanged.

## Verification on Mac

Terminal 1 stopped. Terminal 2: `npx eslint . && npx tsc --noEmit && npx vitest run && python3 scripts/test-research-label.py "$HOME/Downloads/GapRadar test responses.csv" && npm run build`. Expected 361 Vitest tests, 7 Python tests, 36 generated static pages. Start production in Terminal 1: `npm run start -- --hostname 127.0.0.1 --port 3000`. In Terminal 2: `curl -fsS http://127.0.0.1:3000/competitors -o /tmp/gapradar-competitors.html` then verify rendered headings, table and disclaimer. Browser: inspect desktop and 390px width, keyboard focus, all evidence links, downloaded JSON, and zero horizontal overflow. No browser/runtime claim until these checks pass.
