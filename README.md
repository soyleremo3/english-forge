# EnglishForge

A personal English vocabulary trainer built for one learner (a Turkish speaker preparing for IELTS). It turns the 2,800 most useful English words into a short daily routine: learn new words in groups of 8, prove it in a typed quiz, review on an FSRS spaced-repetition schedule, write sentences, and keep a streak going.

It runs as an installable web app (PWA) on the phone and in the desktop browser. Access is limited to an allow-list of e-mail addresses, so the deployment is private.

> Phase 1 (core study loop and motivation) is complete. AI feedback, a reader, a video library and IELTS practice are planned for later phases.

## Features

**Daily routine**
- A "Today" screen with four tasks (review, new words, daily test, sentences), a progress ring, streak, XP and level. The study day starts at 04:00 Istanbul time.
- Tasks unlock in order; finishing all required tasks completes the day with a small celebration.

**Learning new words**
- Placement: mark the words you already know from the first 1,000 NGSL words, so they never enter the queue.
- Groups of 8 flashcards: flip, "I knew it" / "I didn't". Known cards leave the loop; the rest come back until the group is done, then a typed quiz.
- Typed answers in both directions (Turkish → English, English → Turkish) with forgiving checking: Turkish/English normalisation, accepted alternatives and Damerau-Levenshtein "almost" answers.

**Remembering them**
- FSRS spaced repetition (`ts-fsrs`). The first review is always the next day; wrong quiz answers are recorded as `Again`.
- A daily test over today's words once all groups are done.
- Sentence practice: write at least 3 sentences with recent words, the ones you struggled with first.

**Word bank**
- Search, filters (status, source, CEFR, date), editing meanings and alternatives, adding your own words, CSV and Anki TSV export.

**Motivation**
- XP and levels, streaks with automatic streak freezes, a 12-month activity calendar, badges, and a weekly report that adapts the daily new-word count.

**Practical bits**
- Installable PWA (iPhone: Share → Add to Home Screen), mobile-first layout down to 360 px, dark mode, keyboard shortcuts, visible focus and `prefers-reduced-motion` support.
- "Download my data" exports everything as JSON.
- Study sessions survive a page reload.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Phone / desktop browser (PWA)"]
    UI["React 19 UI<br/>Zustand session stores (localStorage)"]
  end

  subgraph Vercel
    Proxy["proxy.ts<br/>session refresh + allow-list"]
    App["Next.js App Router<br/>Server Components, Server Actions,<br/>Route Handlers"]
    Cron["Vercel Cron (daily)"]
  end

  subgraph Supabase
    Auth["Auth (e-mail + password)"]
    DB[("Postgres<br/>RLS: user_id = auth.uid()")]
  end

  Gemini["Google Gemini API<br/>(server only, later phases)"]

  UI --> Proxy --> App
  App --> Auth
  App --> DB
  App -. "AI routes" .-> Gemini
  Cron -- "Bearer CRON_SECRET" --> Keepalive["/api/cron/keepalive"] --> DB
```

- **Pure logic is separated from I/O.** Answer checking, the group study state machine, quiz building, FSRS wrapper, streak/XP/badge rules and date handling live in plain TypeScript modules with unit tests (`src/lib/**`). Database access is in `*-server.ts` modules marked `server-only`.
- **One clock.** All "what day is it" logic goes through `src/lib/time.ts` (Europe/Istanbul, 04:00 day boundary). In development a cookie can shift the clock forward to test the next day; production ignores it.
- **Security.** Every table has row-level security. Only allow-listed e-mails can sign in; sign-ups are disabled. The AI key never has a `NEXT_PUBLIC_` prefix and AI code only runs on the server.
- **Free tiers.** A daily Vercel Cron pings the database so the free Supabase project is not paused after a week of inactivity.

```
src/app/(app)/   signed-in routes (Today, study, quiz, sentences, words, me, about)
src/app/api/     route handlers (cron keepalive)
src/components/  UI components
src/lib/         domain logic (pure, tested) and server-only data access
src/i18n/tr.ts   all UI strings (Turkish)
supabase/        SQL migrations
scripts/         word enrichment, seeding, account and e2e helpers
data/            word list data (CC BY-SA 4.0)
docs/SPEC.md     full product and technical spec (Turkish)
```

## Tech stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Supabase (`@supabase/ssr`) · Vercel AI SDK with Gemini · ts-fsrs · Zustand · zod · Vitest + Testing Library · Playwright

## Running locally

Requirements: Node.js 22+, a Supabase project.

```bash
npm install
cp .env.example .env.local      # fill in the values (see below)
npm run db:push                 # apply migrations (needs `supabase link`)
npm run seed                    # load data/words.ngsl.json into the words table
npm run users                   # create an account and set its password
npm run dev                     # http://localhost:3000
```

Use `npm run dev:lan` to open the dev server from a phone on the same network.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `dev:lan` | Development server (local / LAN) |
| `npm run build` / `start` | Production build and server |
| `npm run lint` · `typecheck` · `test` | ESLint, `tsc --noEmit`, Vitest unit tests |
| `npm run test:e2e` | Playwright against a local production build (desktop Chromium + iPhone WebKit) |
| `npm run test:e2e:dev` | Playwright flows that need the dev clock tools, run with a throw-away automation account |
| `npm run enrich` | Enrich the NGSL list with Gemini (Turkish meanings, examples, CEFR) |
| `npm run words:report` | Quality summary of the enriched word list |

### Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | local + Vercel | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | local + Vercel | Supabase publishable key (safe to expose, protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | local only | Seeding and admin scripts. Never deployed |
| `SUPABASE_DB_PASSWORD` | local only | Supabase CLI. Never deployed |
| `GOOGLE_GENERATIVE_AI_API_KEY` | local + Vercel | Gemini key, server only |
| `GEMINI_MODELS` | local + Vercel | Comma-separated model fallback order |
| `AI_DAILY_LIMIT` | local + Vercel | Daily AI request budget (default 150) |
| `ALLOWED_EMAILS` | local + Vercel | Comma-separated list of e-mails that may sign in |
| `EMAIL_CODE_LOGIN` | local + Vercel | `true` enables 6-digit e-mail code sign-in (needs custom SMTP) |
| `CRON_SECRET` | Vercel (+ local) | Protects `/api/cron/keepalive` |
| `APP_TIMEZONE` | local + Vercel | `Europe/Istanbul` |
| `DAY_START_HOUR` | local + Vercel | `4` |
| `E2E_EMAIL`, `E2E_PASSWORD` | local only, optional | Playwright test account |

## Deployment

Deployed on Vercel from the `main` branch (every push deploys). `vercel.json` schedules the daily keepalive cron. In Supabase → Authentication → URL Configuration the Site URL is the Vercel address; local addresses stay in the redirect list for development.

## Licenses and attribution

- **Code:** [MIT](LICENSE).
- **Word data:** the [New General Service List (NGSL) 1.2](https://www.newgeneralservicelist.com/) and the [New Academic Word List (NAWL) 1.2](https://www.newgeneralservicelist.com/new-academic-word-list) by Browne, C., Culligan, B. and Phillips, J. (2013), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The Turkish meanings, definitions, examples and CEFR estimates added in `data/words.ngsl.json` were generated with Google Gemini and are shared under the same license. See [`data/LICENSE`](data/LICENSE).
- **German word data** (`data/de/`): articles, plurals, verb forms and part of the Turkish meanings come from Wiktionary (English and German editions, by Wiktionary contributors) via [kaikki.org](https://kaikki.org/) / wiktextract; frequency ranks from [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave (OpenSubtitles 2018). Both CC BY-SA 4.0. Example sentences, the remaining Turkish meanings and the topic word selection were written by Claude. Derived files are shared under CC BY-SA 4.0. Sources and versions: [`docs/DE_SOURCES.md`](docs/DE_SOURCES.md).
- **Privacy note:** AI features use the free tier of the Gemini API, where submitted content may be used by Google to improve its products. The app warns against entering personal information and works without AI.
