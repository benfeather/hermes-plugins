# hermes-plugins

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `benfeather/hermes-plugins`, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Verification

The plugins' pages are driven in the Webapp of a throwaway Hermes in Docker, by check scripts that print each claim they saw. See `docs/agents/verify.md`.
