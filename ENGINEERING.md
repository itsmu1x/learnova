# Learnova: engineering overview

How Learnova is built. For what it does and the live demo, see the [README](README.md).

Learnova is a full-stack e-learning platform in one TypeScript monorepo: a Next.js web app, a
Flutter mobile app and an Express REST API on PostgreSQL.

## Highlights

- **Modular Express + TypeScript API.** Each feature is a module with its routes and a service
  layer; the core modules (auth, courses, users) also have a repository layer for their queries.
  Requests are validated with Zod at the edge.
- **Bitmask permission system.** Each role stores its permissions as a `BIGINT` bitmask, split into
  page permissions (which panels you can open) and action permissions (what you can change).
  `authorize()` middleware checks them per route.
- **PostgreSQL + Drizzle ORM** with typed schemas, committed migrations, and soft deletes
  (`deleted_at`) on the business tables. The audit log is append-only.
- **Auth:** JWT access tokens and rotating refresh tokens in httpOnly cookies (with a short grace
  window so two tabs refreshing at once don't log each other out), email verification, password
  reset, and Google / GitHub OAuth. Login and signup are rate-limited.
- **Read-only demo accounts.** One middleware refuses every write from accounts with the `demo`
  role and masks other people's personal data in their responses, so the public demo logins can
  open the admin and instructor panels safely.
- **Video via Mux.** Browsers upload straight to Mux, so no raw video touches the API. Playback uses
  signed tokens, issued only to enrolled learners, the course owner and admins.
- **Images via ImageKit.**
- **Payments via Stripe:** Checkout for single courses and the monthly Pro subscription, a signed
  webhook that grants access, cancellation at period end, and admin refunds.
- **AI behind one interface** with swappable providers: OpenAI, Gemini, Claude and Groq, plus a mock
  for local development. It powers the lesson-aware AI tutor (it answers from the lesson's
  transcript), lesson summaries and quizzes, and course descriptions for instructors. The tutor,
  summaries and quizzes are limited to enrolled learners.
- **Certificates:** server-generated PDFs with a unique ID and a QR code that links to a public
  verification page.
- **Search:** PostgreSQL full-text search across courses, lessons and instructors, behind a
  `SearchProvider` interface so another engine could replace it.
- **Audit log** of admin and instructor actions, showing what changed (before and after).
- **Clients:** a Next.js App Router web app (learner, instructor and admin areas) and a Flutter
  learner app.

## Monorepo layout

```
learnova/
├── apps/
│   ├── web/        # Next.js App Router (learner, instructor, admin)
│   ├── api/        # Express.js modular API
│   └── mobile/     # Flutter learner app
├── packages/
│   ├── ui/         # Shared React UI primitives
│   ├── database/   # Drizzle schema, client, migrations, seed scripts
│   ├── auth/       # Password hashing, JWT, token rotation, OAuth
│   ├── shared/     # Bitmask permissions, types, DTOs, errors
│   └── config/     # Typed environment loading and app constants
├── scripts/        # make-demo-video.sh (placeholder lesson videos)
└── docs/           # architecture, database, permissions, api, setup, features
```

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env      # fill in DATABASE_URL, secrets, and the provider keys you need

# 3. Set up the database
npm run db:migrate        # apply the committed migrations
npm run db:seed           # roles, permissions, categories, base accounts
npm run db:seed:demo      # optional: demo courses, learners, reviews, certificates

# 4. Run
npm run dev:api           # API at http://localhost:4000/api/v1
npm run dev:web           # web at http://localhost:3000
```

Without Mux, Stripe or AI keys the app still runs: uploads are marked ready for local
development, and the AI uses the mock provider. See [`docs/setup.md`](docs/setup.md) for the full
guide.

## Documentation

| Doc | Description |
| --- | --- |
| [architecture.md](docs/architecture.md) | System design and layering |
| [database.md](docs/database.md) | Schema, relations, soft deletes |
| [permissions.md](docs/permissions.md) | Bitmask permission model |
| [api.md](docs/api.md) | REST API reference (`/api/v1`) |
| [setup.md](docs/setup.md) | Local development guide |
| [features.md](docs/features.md) | Product feature overview |
