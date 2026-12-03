# birlinq Frontend — Claude Code Instructions

## Project Identity

Web frontend for **birlinq** (BirSpace group) — a scenario-based QR platform. A stranger
scans a QR sticker on a car/item/business card and reaches the owner through a scenario
flow, without ever seeing a phone number. This repo is the **consumer** of the Laravel
backend's REST API — it owns no business logic, no database, no auth server. The backend
team's contract is the source of truth: `../birlinq-backend/docs/api/openapi.yaml`.

Built to be **shared with the coming mobile app** (FE-002): the API layer, translations and
design tokens live in `packages/` and are framework-agnostic on purpose — see "The api
package must stay platform-free" below.

**Design source of truth:** Figma file `TjSplk2LZx1iH8hv7WK1y2` ("birlinq"). Brand mark is
final (the "bq" monogram) — see `CONVENTIONS.md` for the full token/logo spec before
touching anything visual.

## Stack (NON-NEGOTIABLE)

- **Next.js 15**, App Router, `apps/web/src/`, TypeScript **strict**
- **Expo SDK 57** (React Native, Expo Router, NativeWind) in `apps/mobile/`
- **Tailwind CSS v4** (`@theme` tokens in `packages/tokens/theme.css`, `@utility` for custom classes — NOT a `tailwind.config.js`)
- **next-intl v4** — RU (default, no URL prefix) / KK / EN
- **No new runtime dependencies without asking first.** No CSS-in-JS libraries, no icon
  packs (icons are inline SVG), no state managers (React state + the two contexts we have
  is enough at this size), no CDNs, no image hotlinking (including Figma asset URLs — they
  expire and are not for production use). The one approved exception is `qrcode` (with
  `@types/qrcode`) in `apps/web`, dynamically imported from `lib/qr.ts` — FE-010. It stays
  out of `packages/*`.
- Package manager: **npm** (there's a `package-lock.json`; don't switch to pnpm/yarn)
- **React, react-dom and the native modules are pinned in the ROOT `package.json`** to the
  versions in `expo/bundledNativeModules.json` (FE-006). One copy of each, repo-wide. Don't
  bump them per app — two copies of React break the web build and native builds outright.

## Operating Environment

- **OS:** Windows 11, project lives at `E:\Work\Projects\bir-space\birlinq-frontend`
- Backend runs separately (`php artisan serve`, local OpenServer/Laragon) at
  `http://localhost:8000/api/v1` — set via `NEXT_PUBLIC_API_URL` in `apps/web/.env.local`
  (copy from `apps/web/.env.example`; never commit it)
- Dev: `npm run dev` → `http://localhost:3000`. Verify with `npm run typecheck`,
  `npm run lint`, `npm test` and `npm run build` before calling anything done — all four
  must be clean; after a change to anything a page renders, also `npm run e2e` (needs the
  build). CI runs all five, plus the mobile `bundle:check`, on every pull request;
  `expo-doctor` runs weekly, because Expo's live SDK patch list moves without us (FE-019,
  FE-020).
- If you're an agent running in a cloud sandbox without network access to
  `registry.npmjs.org`: you cannot run `npm install` there. Do the file work, then hand off
  the actual `npm install`/`npm run build` verification to the user's machine — don't claim
  a build is verified if you couldn't run it.

## Architecture

The repo is an npm-workspaces monorepo (FE-001). Run everything from the root — `npm run dev`,
`npm run typecheck` and `npm run build` delegate to the workspace. Full layout, package
boundaries and migration state: `docs/architecture/monorepo.md`.

```
packages/                  # shared by every client; no Next.js, no DOM
├── api/src/               # types.ts (hand-written from openapi.yaml), client.ts (fetch
│                          # wrapper: JWT refresh-on-401, Idempotency-Key), endpoints.ts,
│                          # limits.ts, config.ts (configureApi — see below)
├── i18n/                  # messages/{ru,kk,en}/*.json, locales, NAMESPACES, loadMessages
├── tokens/theme.css       # Tailwind @theme block — the design tokens
├── platform/src/          # Platform contract: PlatformProvider, usePlatform,
│                          # useApi, useHref. No implementations live here.
└── core/src/              # headless hooks both apps render over: AuthProvider/useAuth,
                           # useOverview, useInteractions, useQrList, useCards, useCard,
                           # useCreateCard, useCardStats, useBusinessOverview, useProfile,
                           # privacy presets. No JSX, no DOM, and no translated strings —
                           # errors come back as codes.

apps/web/src/
├── app/[locale]/          # App Router pages, one per route; locale-aware via next-intl
│   └── layout.tsx         # <html>/<body>, NextIntlClientProvider, WebPlatform, AuthProvider
├── components/
│   ├── ui/                # Shared design system — Button, Card, Input, Select, Badge,
│   │                      # ConfirmModal, Logo, LogoMark, Spinner, LangSwitcher. Changes
│   │                      # here cascade everywhere; treat as a mini design-system package.
│   ├── {landing,public,auth,activation,dashboard}/   # feature-scoped, own their section only
│   └── {card,business,forms,legal}/   # public card + themes, Business cabinet, form
│                          # primitives, legal pages (FE-011…FE-013)
├── content/legal/         # the four legal documents, RU, server-only (FE-013)
├── lib/
│   ├── api-config.ts      # configureApi({ baseUrl, tokenStore }) — the web binding
│   ├── platform.tsx       # WebPlatform: the real API, no link prefix (/mock nests its own)
│   ├── qr.ts              # qrcode behind a dynamic import (FE-010); share.ts, public-url.ts
│   │                      # (cardUrl() on NEXT_PUBLIC_APP_URL) around it
│   └── auth/              # token-store.ts (access in memory, refresh in localStorage),
│                          # auth-provider.tsx (binds @birlinq/core's AuthProvider to it —
│                          # a server component can't pass an object of functions to a
│                          # client one, so the binding happens client-side)
├── i18n/                  # routing.ts (next-intl binding), request.ts, navigation.ts

apps/mobile/               # Expo SDK 57, file-based routing
├── app/                   # _layout.tsx (hydrate + IntlProvider + platform + auth),
│                          # index (sign-in), (cabinet)/ tabs: dashboard, interactions, qr
├── src/                   # platform.tsx, api-config.ts, token-store.ts (Keychain/Keystore)
└── tailwind.config.js     # NativeWind, theme parsed out of packages/tokens/theme.css
```

### Data flow
`page.tsx` (server component, reads `params.locale`, calls `setRequestLocale`) → feature
components (client components where interactive) → `@birlinq/api` `endpoints` → `apiFetch`
(auth header + refresh + idempotency) → backend.

### The api package must stay platform-free
`packages/api` never reads `process.env` or touches storage. Both arrive through
`configureApi({ baseUrl, tokenStore })`, which `apps/web/src/lib/api-config.ts` calls once at
boot and `apps/mobile/src/api-config.ts` mirrors with Expo's values. So: don't import
`next/*`, `react-native`, or DOM globals into `packages/`, and don't reach for
`NEXT_PUBLIC_*` there — add a config field instead.

## Critical Invariants (NEVER violate)

1. **Cursor pagination only**, matching the backend. Never build offset/page-number UI.
2. **`Idempotency-Key` header** on exactly the calls whose backend routes carry the
   idempotency middleware: `POST /qr/activate`, `POST /qr/{id}/pause`,
   `POST /qr/{id}/resume`, `POST /entities` (create a card or a car) and scenario submit
   (`POST /public/q/{code}/scenarios/{id}`). Interaction resolve, entity
   `PATCH`/`PUT`/`DELETE` (title, status, vehicle, contact, privacy), card image and
   account avatar uploads and the profile writes deliberately send none: their routes
   carry no idempotency middleware, and a repeat is harmless. Already wired in
   `endpoints.ts` via `newIdempotencyKey()` — use those functions, don't hand-roll
   `fetch`.
3. **JWT handling**: access token lives in memory only (never localStorage/cookies), refresh
   token in localStorage, single-flight refresh-and-retry on 401. Don't "simplify" this by
   storing the access token — it's the one thing the backend's threat model cares about.
4. **Locale mapping**: URL/UI locale is ISO `kk`; the backend expects `kz`. Always go through
   `toApiLocale()` — never send the UI locale string straight to the API.
5. **No hardcoded UI strings.** Every visible string goes through the translation layer —
   `next-intl` on the web, `use-intl` on native, same messages out of `@birlinq/i18n` — with
   RU + KK + EN all filled; never ship a namespace with only RU.
   Brand/product names (birlinq, Move, Business, ID, partner names) are the one exception —
   they're never translated.
6. **Brand color ≠ status color.** `accent` (brand blue) is for interactive/highlight UI.
   `success`/`warn`/`danger` are status semantics (activated, resolved, error) and must stay
   independently adjustable. Don't reuse one for the other just because the hex is close.
7. **Push is web-only** (FE-008). The backend's channel is VAPID web push, which needs a
   service worker — `apps/mobile` has no push and cannot get one until the backend adds
   FCM/APNs. Keep `usePush` in `apps/web/src/lib/push.ts`; it must never move to
   `packages/core`. On iOS it only works in an installed PWA, so the UI explains that instead
   of showing a dead button — don't "simplify" that branch away. The Home Screen app has its
   own storage, so the owner signs in again inside it; don't try to hand the session over
   (FE-009). Push needs https: a phone on `http://192.168.x.x` cannot subscribe, and a
   production build must be made with `NEXT_PUBLIC_VAPID_PUBLIC_KEY` set — it is inlined at
   `next build`, not read by `next start`.
8. **PrivacyFilter is a backend concept, not a frontend one** — never render a field the
   public payload didn't send, and never add a client-side toggle that fakes hiding a field
   the API already sent. If something needs hiding, it needs a backend privacy setting.
9. **Legal bodies stay out of the i18n packages** (FE-013). The four documents are Russian
   content in `apps/web/src/content/legal/*.ru.json`, imported by the server component
   `LegalPage` only; the `legal` namespace carries the frame (titles, notice) and nothing
   else. Never move a paragraph of them into a message file, and never import `content/`
   from a client component.

## Design System — read `CONVENTIONS.md` before touching anything visual

Short version: dark, near-black premium surfaces; the "bq" logo mark (`LogoMark.tsx`) is the
one gradient signature — use it and `text-brand-gradient`/`bg-brand-gradient` sparingly, not
on every button. Vertical sub-brand colors (`move`/`id`/`biz`) are landing-page-only, never
in the dashboard/auth/public product UI. Card themes are the one scoped exception (FE-012):
CSS variables on the card's `<article>` from `components/card/themes.ts`, nowhere else. Full
token list, component API, and Figma workflow notes live in `CONVENTIONS.md` — that file is
the working reference; this file is the rules.

## Working Approach

### Before building any new page/section:
1. Read `CONVENTIONS.md` in full — tokens, component props, i18n pattern, API layer.
2. Check `../birlinq-backend/docs/api/openapi.yaml` for the actual contract (request/response
   shape, error codes) — don't guess a field name.
3. Check whether a Figma frame exists for it (`mcp__Figma__get_design_context` /
   `get_screenshot`) before inventing a layout. Note: the Figma MCP tool call quota is shared
   and low (Starter plan) — batch reads, don't re-fetch the same frame repeatedly, and if
   rate-limited, ask the user for a screenshot/export instead of retrying.
4. If backend behavior is unclear or missing from the OpenAPI spec, say so — don't invent
   an endpoint or field shape and hope it matches.

### Per-task discipline
- Use the task list (`TaskCreate`/`TaskUpdate` in Cowork, `TodoWrite` in Claude Code) for
  anything with more than 2–3 distinct steps.
- After any non-trivial change: `npm run typecheck` and `npm test`. `npm test` includes the
  locale check (`packages/i18n/src/messages.test.ts`): same keys, no empty strings and the
  same ICU placeholders in RU, KK and EN — mismatched key sets are the most common
  self-inflicted bug in this repo. It also enforces that `packages/*` stay platform-free
  (`packages/boundaries.test.ts`).
- Show what changed before large rewrites; prefer editing existing components over
  duplicating them with a new name.

## Tooling — which plugin, skill or connector for which step

The owner's standard set. Use a tool only if it is installed in the current session; if it is
missing, do the step by hand and say so — never skip the step silently. Nothing here outranks
the sections above: when a skill's advice contradicts Stack, Critical Invariants or
`CONVENTIONS.md`, this file wins and the skill's advice is dropped.

| Step | Use | Repo-specific rule |
|---|---|---|
| Understand code before editing | `feature-dev:code-explorer` (or Explore for a plain search) | Start from `docs/architecture/monorepo.md`, not a full-tree scan |
| New feature or page | `feature-dev:feature-dev` | An architectural choice still needs an approved `FE-NNN` entry **before** implementation; the skill's blueprint does not replace it |
| React / Next.js performance | `vercel:react-best-practices` | Applies to `apps/web` (App Router). Ignore any rule that needs a new dependency or a state manager |
| Bug | `engineering:debug`; with a Jam link, read its console and network logs first (Jam connector) | Reproduce against the real backend or the `/mock` tree, say which |
| Before every commit | `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, then `npm run e2e` if a page could render differently | Lint runs from the root with `--max-warnings 0`: fix a warning or turn the rule off in `eslint.config.mjs` with its reason — never `eslint-disable` to get green. A new `/mock` screen goes into `MOCK_ROUTES` in `apps/web/e2e/support.ts`. See "Verification gaps" below for what this does not cover |
| Before a PR | `pr-review-toolkit:review-pr`, always with `silent-failure-hunter` | `publicApi.trackEvent` is fire-and-forget by design — not a finding. A swallowed error in `packages/api/src/client.ts` (refresh-on-401) always is |
| PR already on GitHub | `code-review:code-review`; PRs and issues through the `github` plugin | Don't also run `engineering:code-review` — one review pass, not three |
| Security | `claude-security` (scan changes) on anything touching `packages/api/src/client.ts`, `lib/auth/*`, `lib/push.ts`, `public/sw.js`, or the public forms (scenario, lead, abuse) | Invariant 3 (JWT) and invariant 8 (PrivacyFilter) are the threat model; a "simplification" there is a finding |
| Accessibility | `apps/web/e2e/a11y.spec.ts` (axe, WCAG 2.1 AA) runs in CI; `design:accessibility-review` on top before shipping a new public or auth page, and add the page to that spec | Fix contrast with the contrast tokens in `CONVENTIONS.md`, never a hand-picked hex, and never by excluding an axe rule |
| Indexing / metadata | `seo-audit:technical-seo-code-audit` when a change touches `generateMetadata`, `robots`, `manifest.ts`, `middleware.ts` or route structure | Public cards (`/p/[alias]`) are `noindex` on purpose — never "fix" that. A new private top-level route goes into `NOINDEX_PREFIXES` in `apps/web/next.config.ts`; never add a `Disallow` to `robots.ts` (FE-019) |
| Design from Figma | Figma connector, as described in "Working Approach" | Quota is low: batch reads |
| UX copy | `design:ux-copy` | Output lands in `packages/i18n/messages`, all three locales |
| Release | `engineering:deploy-checklist` on top of the README deploy checklist | README wins on order and env vars (`NEXT_PUBLIC_*` are inlined at build) |

### Do NOT use here
- `frontend-design` for product UI — it optimises for a distinctive look; this repo has a
  fixed design system. Tokens and components come from `CONVENTIONS.md` only.
- `vercel:deploy`, `vercel:env`, `vercel:bootstrap` and the other Vercel platform skills —
  unless the owner confirms in the session that this app is hosted on Vercel.
- `laravel-best-practices` and anything else that would edit `../birlinq-backend/`.
- Postman as a contract source — the contract is `../birlinq-backend/docs/api/openapi.yaml`.
- `code-modernization:*` — nothing here is legacy.

### Verification gaps (what the gates still do not cover)
Closed by FE-019 and FE-020: ESLint (web + packages), unit tests, the refresh-on-401 tests,
the locale key-set and package-boundary checks, e2e smoke of every page in RU/KK/EN over
`/mock`, axe on the public and auth pages, `bundle:check` in CI and a weekly `expo-doctor`, and
`noindex` on private routes. What remains:
- **Nothing runs against the real backend.** E2E covers the `/mock` tree, whose endpoints
  are hand-written fixtures. A contract drift between `types.ts` and `openapi.yaml` shows
  up only in manual testing. Don't claim a flow works against the API because e2e is green.
- **The cabinet is not under axe.** It is smoke-tested in three locales, but
  `a11y.spec.ts` covers the public, scan, card, activation and auth pages only.
- **Mobile is not run.** CI typechecks it and builds the Android bundle, and `expo-doctor`
  runs weekly; nothing renders a screen. A red weekly doctor run is SDK drift: fix it with
  `npx expo install --check` before it piles up. `apps/mobile` is also not linted (`eslint-config-expo`
  not adopted — a new dev dependency: propose, approve, log).
- **Interaction flows are thin.** Smoke checks that each screen renders; only the plate
  field is driven end to end. Add a flow test with any change to a form's behaviour.

## Anti-Patterns I Will Reject

- Hardcoded copy in JSX (must go through `next-intl`)
- Inline hex colors that duplicate an existing token (`#2e63e0` instead of `bg-accent`/`text-move`/etc.)
- A new npm dependency added without asking first
- Hotlinked Figma asset URLs (`figma.com/api/mcp/asset/...`) left in committed code — they expire
- Re-implementing `fetch` calls instead of using the endpoints from `@birlinq/api`
- Storing the JWT access token in `localStorage` or a cookie
- Offset-based pagination UI (`?page=2`) — the API is cursor-only
- Adding a translation key to `ru` only "for now" — all three locales, every time
- Transcribing a Figma frame as absolute-positioned pixel `<div>`s — rebuild with flex/grid,
  mobile-first, responsive
- Editing anything under `../birlinq-backend/` from this repo's context
- Silent scope creep on design changes — if a request implies a big theme change (like the
  bq rebrand), say what's changing and why before repainting two dozen files

## Files I MUST NOT Touch Without Explicit Permission

- Anything under `../birlinq-backend/` (separate repo, separate team boundary — same rule
  the backend's own `CLAUDE.md` states in reverse)
- `apps/web/.env.local` (only edit `apps/web/.env.example`)
- `apps/web/src/components/ui/*` component **APIs** (props) without checking call sites first — these
  are shared across every feature area; a prop rename cascades everywhere
- `node_modules/`, `.next/`, `package-lock.json` (regenerate via npm, don't hand-edit)

## Output Preferences

- Direct, no fluff — same as the backend repo's convention.
- Russian is fine for discussion; **code, comments, identifiers — English only** (matches
  backend convention, keeps the codebase consistent for anyone touching both repos).
- Show file paths with backslashes when talking about the Windows filesystem location,
  forward slashes in code/imports.
- Use the task list for any multi-step work; update it as you go, not all at once at the end.

## Quick References

| File | Purpose |
|---|---|
| `CONVENTIONS.md` | Design tokens, logo/brand usage, component API, i18n pattern, Figma workflow — read before any UI work |
| `README.md` | What's built, routes ↔ backend endpoints table, setup |
| `docs/decision-log.md` | **This repo's own decisions** (`FE-NNN`, append-only) — structure, client stack, platform choices. Frontend decisions go here, not in the backend's log |
| `docs/architecture/monorepo.md` | Monorepo layout (web + Expo app over shared packages), package boundaries, release model, migration state (FE-001, FE-002) |
| `../birlinq-backend/docs/api/openapi.yaml` | API contract (read-only from here) |
| `../birlinq-backend/docs/decision-log.md` | Backend's own log (`D-NNN`) — read for context, never write to it. Anything binding both sides (contract, notification channels, privacy) is theirs to decide |
| `../birlinq-backend/docs/architecture/overview.md` | System-level architecture (auth flow, scenario engine) |
| `packages/api/src/types.ts` | Hand-written API types — keep in sync with the OpenAPI spec |
| `apps/web/.env.example` | All frontend env vars documented |
| `CLAUDE.md` | This file — read first every session |

## Session Start Checklist

1. Read this file (`CLAUDE.md`)
2. Read `docs/decision-log.md` — check whether the question was already decided, and what is
   still open
3. Read `CONVENTIONS.md` if the task touches anything visual
4. Skim `../birlinq-backend/docs/api/openapi.yaml` if the task touches API calls
5. Confirm scope before a broad restyle or refactor — narrate the plan, then execute

### Deciding something new

If a task needs an architectural decision this repo owns, append an `FE-NNN` entry to
`docs/decision-log.md` **before** implementing it, and get it approved. Never edit a
historical entry — supersede it. If the decision binds the backend too, it is theirs: raise
it with the backend lead rather than writing it down here as settled.
