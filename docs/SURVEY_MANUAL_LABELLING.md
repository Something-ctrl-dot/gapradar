# Offline survey manual labelling (synthetic fixture)

Uses the same structured validation as the Survey Research dashboard. The known
60-submission synthetic fixture has 53 usable records, containing 36 experience
and 27 improvement answers. No labels are automatically assigned.

Run from the repo with Next.js stopped:

```
python3 scripts/research-label.py "$HOME/Downloads/GapRadar test responses.csv" status
python3 scripts/research-label.py "$HOME/Downloads/GapRadar test responses.csv" label
python3 scripts/research-label.py "$HOME/Downloads/GapRadar test responses.csv" edit --answer 1
python3 scripts/research-label.py "$HOME/Downloads/GapRadar test responses.csv" export
python3 scripts/test-research-label.py "$HOME/Downloads/GapRadar test responses.csv"
```

Choose a sentiment, one primary theme, and whether the text expresses an
explicit unresolved need. Positive/negative/mixed/neutral describe the text,
not the respondent; use Unclear if ambiguous. An improvement suggestion is not
necessarily an unmet need. Use No clear theme when no listed theme is apparent.
Choose Other for a clear unlisted theme. Skip with `s`, quit with `q`; only
complete labels save. Re-run `label` to resume; `edit --answer N` corrects a label.
Run only one session at a time. The CSV is never modified. Exact file bytes bind
progress to a particular fixture; an edited/re-exported CSV starts new progress.

State and export are stored under `~/.gapradar-survey-labels` (outside the repo),
with no raw text in state or aggregate output. Do not commit state, raw CSVs or
individual labels. The aggregate export contains separate experience and
improvement distributions with labelled-answer denominators, not respondent
prevalence. Partial results are not representative. No automatic dashboard
publication is performed. The tool refuses anything except explicit synthetic
labels; it is not a consent or provenance verification service. Real survey
workflow and disclosure controls are not implemented by this change.
