## Monorepo Structure

- `apps/web/` – Astro marketing site, served by an edge worker that also routes traffic to the app/api workers via service bindings
- `apps/app/` – Main SPA (React, TanStack Router file-based routing)
- `apps/api/` – API server (Hono + tRPC + Better Auth)
- `apps/email/` – React Email templates (built before API dev server starts)
- `packages/ui/` – shadcn/ui components (new-york style)
- `packages/core/` – Shared utilities
- `db/` – Drizzle ORM schemas and migrations (Neon PostgreSQL)
- `infra/` – Terraform (Hyperdrive and optional R2 storage; Wrangler owns Workers and DNS)
- `docs/` – VitePress docs; `docs/adr/` for architecture decision records

## Tech Stack

- **Toolchain:** Bun >=1.4.0 (package manager, scripts, local API server), TypeScript 7.0 (native compiler), Oxlint + Oxfmt, ESM (`"type": "module"`)
- **Production runtime:** Cloudflare Workers (workerd) – not Bun. Code that ships must run on Workers APIs.
- **Frontend:** React 19, TanStack Router, TanStack Query, Jotai, shadcn/ui (new-york), Tailwind CSS v4
- **Backend:** Hono, tRPC 11, Better Auth (email OTP, passkey, Google OAuth, organizations)
- **Database:** Neon PostgreSQL, Drizzle ORM (`snake_case` casing), Cloudflare Hyperdrive
- **Email:** React Email, Resend
- **Testing:** Vitest, Happy DOM, PGlite (in-process Postgres, no service to start)
- **Deployment:** Cloudflare Workers (Wrangler), Terraform

## Commands

```bash
bun dev                        # Start web + api + app concurrently
bun run build                  # Build email, web, api, and app workspaces
bun run test                   # Vitest (watch mode; --run for single run)
bun lint                       # Oxlint
bun run format:check           # Oxfmt (bun run format writes)
bun typecheck                  # tsc --build (builds apps/email for its types)
bun infra:check                # Terraform fmt + validate, no credentials or state
bun ui:add <component>         # Add shadcn/ui component to packages/ui
bun deploy:{staging,production} # Build and deploy api → app → web; no migrations

# Per-app: bun {web,app,api}:{dev,build,deploy}; test for app/api, check for web
# Database: bun db:{push,generate,migrate,studio,seed,export}
#   :staging / :production on migrate, studio, export; seed stops at :staging;
#   generate is local-only, and push refuses a non-local database
```

## Verification

- Run the narrowest checks covering what you changed, then report what you ran. Never imply verification you did not perform.
- Do not run migrations, deployments, or Terraform `plan`/`apply` unless explicitly asked – they act on shared environments.

## Architecture

- Three workers: web (marketing site + edge router), app (SPA assets), api (Hono server).
- API worker has `nodejs_compat` enabled; web and app workers do NOT.
- Web worker routes: `/api/*` → API worker, app routes → App worker, static → assets.
- Service bindings connect workers internally (no public cross-worker URLs).
- Per-workspace conventions live in subdirectory `AGENTS.md` files: `apps/api/`, `apps/app/`, `db/`, `infra/`, `packages/ui/`.

## Agent Tooling

- `AGENTS.md` files are the canonical instructions; per-tool files (`CLAUDE.md`, `.gemini/settings.json`) only point at them.
- **Every directory with an `AGENTS.md` needs a sibling `CLAUDE.md` containing `@AGENTS.md`.** Codex scopes nested `AGENTS.md` to its directory tree natively; Claude Code's nested lookup matches only `CLAUDE.md`, so without the adapter it never loads the scoped file. Adding a scoped `AGENTS.md` without one is a silent no-op for Claude.
- **Skills live in `.agents/skills/<name>/SKILL.md`, symlinked into `.claude/skills/<name>/`.** Both vendors build on the Agent Skills format, but only the discovery paths differ: Codex scans `.agents/skills/` from the repo root natively, Claude Code scans `.claude/skills/`. One canonical copy plus a symlink is what makes a skill visible to both. Third-party skills installed by the `skills` CLI are tracked in `skills-lock.json` – do not hand-edit those directories.
- Skills are for workflows the model should recognise and reach for on its own; their `description` is the trigger. A prompt you invoke deliberately stays a Claude Code command in `.claude/commands/<name>.md`, which has no portable equivalent.
- `*.local.md` and `*.local.json` are gitignored – personal prompts and settings stay out of the repo.

## Design Philosophy

- Simplest correct solution. No speculative abstractions – add them only when a real second use case exists.
- No superficial work: no coverage-only tests, no redundant comments, no wrappers that just forward calls.
- Fail loudly in core logic. Do not silently swallow errors or mask incorrect state.
- Three similar lines are better than a premature abstraction.
- Prefer explicit, readable code over clever or compressed patterns.
- Use precise TypeScript types. Avoid `any` and unnecessary type assertions – let the compiler enforce correctness.
- Document non-obvious trade-offs and decisions. Explain why, not what – every word must add value.

## Formatting

- Import order belongs to Oxfmt (`sortImports` in `.oxfmtrc.json`): applied by `bun run format`, checked by `bun run format:check` in CI and by lint-staged on commit. Do not reintroduce an editor code action or a lint rule for it.

## Markdown

- Prose is not hard-wrapped: keep each paragraph on one line and use paragraphs, lists and headings for structure. Oxfmt enforces this with `proseWrap: "never"`.
- Keep a blank line after a VitePress container's opening marker and before its closing `:::`. Oxfmt does not recognise `:::`, so an adjacent line gets folded into the marker, turning the body into the container title and swallowing everything up to the next `:::`.

<!-- flaregate:begin -->

## flaregate (test gate)

- After every edit run `bun run check` (or `bun run flaregate -- hook check` from a Cursor/OpenCode/shell hook). Never run the full test suite inside the edit loop. If the script is `fg:check`, that is the gate — do **not** run a legacy repo `check` script instead.
- **Never** run raw `tsc`, `bun run types`, or any full-repo typecheck while editing — that is what `bun run check` is for (affected lint/tests + cached typecheck). Full typecheck lives in `bun run ship` only.
- Before reporting done or pushing run `bun run ship` locally. Never skip it. Flaregate does **not** run in GitHub Actions or Workers Builds — it is dev-side only.
- flaregate is not a dependency: it runs through the pinned github launcher in the `flaregate` script, so deploy builds never install it. After edits use **`bun run check` / `bun run ship` / `bun run verify` only** — never raw `tsc` and never a bare `npx flaregate` / `bunx flaregate` (wrong package / broken github bin). Re-pin with `bun run flaregate -- init --no-install --ref <sha>`. Never run flaregate when `WORKERS_CI=1`.
- Tests run the way the repo runs them: its own vitest config and projects when its test scripts use vitest; otherwise pure tests under `bun test` and Worker tests (`*.worker.test.ts`, or importing `cloudflare:workers` / `cloudflare:test`) under Node + vitest (`@cloudflare/vitest-plugin` / Miniflare). Prefer `remoteBindings: false` for offline CI-like runs.
- After pushing, run `bun run verify -- <sha>` for the live Workers Builds verdict (Cloudflare’s GitHub check runs).
- Output is compact: one line on pass; on fail only the failing steps with exact `file:line:col`. Fix what it shows; use `-v` only if the distilled output isn't enough, `--json` for scripts.
- `security` in `ship` blocks by default: fix D1 SQL to use `?` + `.bind()`, never commit `.dev.vars`, never put secrets in wrangler `vars` (`wrangler secret put`). Apply the suggested fix in the failure output, then re-run `ship`.
- Flaredump / `.cfreplay.json` captures seed infected tests via `crashRules` in `flaregate.config.json` (pin, maxAffectedFiles, oversize). Export a Vitest regression from the capture so the gate keeps it.
- Opt-in only: run `init` in each repo that should use flaregate; it will not scan or migrate sibling repos.

<!-- flaregate:end -->
