# plugin-openclaw-to-harvestflow — Agent Notes

OpenClaw extension and TypeScript HTTP client for the HarvestFlow backend API (`/api/v1/*`).

## Parent Workspace Check (Read First)

Directory-based rule loaders stop at `.git`. Before modifying API contracts, session statuses, score scales, or release wiring, locate and read the parent repository's `AGENTS.md` and `docs/README.md`:

```bash
git rev-parse --show-superproject-working-tree
```

When mounted inside `HarvestFlow`, read `<superproject>/AGENTS.md` and `<superproject>/docs/README.md` first.

## Architecture & Invariants

- **Contract alignment**: Match HarvestFlow backend status enum (`raw`, `curated`, `approved`, `rejected`) and manual/auto score scale (`1-5` integer).
- **Config parity**: OpenClaw plugin config accepts `HARVESTFLOW_API_URL` / `HARVESTFLOW_API_KEY` (and `baseUrl` / `apiKey` aliases, with env vars taking precedence); `HarvestFlowClient` uses `{ baseUrl, apiKey }`.
- **Envelope unwrapping**: `GET /api/v1/sessions/{session_id}` returns `{"success": true, "session": {...}}`; `HarvestFlowClient.getSession()` must unwrap `response.data.session`.
- **Committed build output**: `dist/` is required by OpenClaw (`package.json` `main` and `openclaw.extensions`); rebuild after any `src/` edit and keep `git diff --exit-code dist/` clean.
- **No host paths or mirrors**: Never commit machine-local paths or non-npmjs mirror URLs in `package-lock.json`.

## Key Files

- `src/client.ts` — Axios client for HarvestFlow REST endpoints
- `src/types/index.ts` — Shared status/score constants and response types
- `src/tools/` — OpenClaw tool handlers (`list`, `scanImport`, `evaluate`, `review`)
- `skills/harvestflow/SKILL.md` — Runtime skill guide loaded by OpenClaw agents
- `tests/contract.test.mjs` — Node test suite covering client unwrapping, bounds, and `SKILL.md` alignment

## Commands

```bash
npm run build   # Compile src/ -> dist/ via tsc
npm test        # Build and run node --test contract suite
```

## Pre-Commit Checklist

- [ ] `npm test` passes (includes `tsc` build)
- [ ] `dist/` matches `src/` changes
- [ ] `SKILL.md`, `src/types/index.ts`, and `src/index.ts` stay aligned on status enum and `1-5` score scale
