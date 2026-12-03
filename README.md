<div align="center">

# Learnova

**A full-stack e-learning platform: video courses, an AI tutor that knows the lesson you're on,
Stripe payments, and certificates anyone can verify.**

### [Open the live site → learnova-app.vercel.app](https://learnova-app.vercel.app/)

</div>

---

## Try it

| Account | Email | Password | What you can see |
| --- | --- | --- | --- |
| Admin (view only) | `admin@learnova.dev` | `Password123` | Users, courses, payments, reviews, roles, audit log |
| Instructor (view only) | `instructor@learnova.dev` | `Password123` | Course builder, lessons, analytics |
| Learner | Sign up with any email | | Enroll, watch, ask the AI tutor, take quizzes |

The demo accounts can open every page but can't change anything. That's enforced by the API, not
just hidden in the UI.

To see how certificate verification works, open
[the sample certificate](https://learnova-app.vercel.app/verify/certificate/LN-HWKN-VC9D-EP6V)
(ID `LN-HWKN-VC9D-EP6V`).

## Screenshots

**Web**

<p>
  <img src="docs/screenshots/web/home.png" alt="Home page" width="49%">
  <img src="docs/screenshots/web/course.png" alt="Course page" width="49%">
</p>
<p>
  <img src="docs/screenshots/web/certificate.png" alt="Public certificate verification page" width="49%">
</p>

**Mobile (Flutter)**

<p>
  <img src="docs/screenshots/mobile/home.png" alt="Mobile home" width="24%">
  <img src="docs/screenshots/mobile/explore.png" alt="Explore courses" width="24%">
  <img src="docs/screenshots/mobile/course.png" alt="Course details" width="24%">
  <img src="docs/screenshots/mobile/my-learning.png" alt="My learning" width="24%">
</p>
<p>
  <img src="docs/screenshots/mobile/course-reviews.png" alt="Course reviews" width="24%">
  <img src="docs/screenshots/mobile/certificates.png" alt="Certificates" width="24%">
  <img src="docs/screenshots/mobile/profile.png" alt="Profile" width="24%">
</p>

## What it does

- **Learners** browse and search courses, buy one or subscribe to Pro, watch video lessons that
  remember where they stopped, ask an AI tutor about the current lesson, read AI summaries, take
  quizzes, and earn a PDF certificate with a QR code.
- **Instructors** apply to teach, build courses (sections, lessons, video uploads, transcripts),
  generate summaries, quizzes and descriptions with AI, and see how their courses are doing.
- **Admins** manage users and roles, review instructor applications, edit any course, issue Stripe
  refunds, moderate reviews, and read an audit log of who changed what.
- **Anyone** can check a certificate on its public verification page.

## Tech stack

| Area | Tools |
| --- | --- |
| Web | Next.js 14 (App Router), React, TypeScript, Tailwind CSS |
| Mobile | Flutter (Dart), Provider, Dio |
| API | Node.js, Express, TypeScript, Zod |
| Data | PostgreSQL (Neon), Drizzle ORM |
| Auth | JWT with rotating refresh tokens, Google and GitHub OAuth |
| Payments | Stripe Checkout, subscriptions, webhooks, refunds |
| Media | Mux (video upload and signed playback), ImageKit (images) |
| AI | OpenAI, Gemini, Claude and Groq behind one interface |
| Email | Resend |
| Hosting | Vercel (web), Render (API), Neon (database) |

All three apps live in one npm-workspaces monorepo, with shared packages for types, permissions,
auth and config.

## Engineering highlights

- **Permissions as bitmasks.** Each role stores its permissions as one `BIGINT`. Middleware checks
  them on every route, and admins can build new roles from the UI.
- **Read-only demo mode in one place.** A single middleware blocks every write from demo accounts
  and masks other people's emails, so the public logins above are safe to share.
- **Paid video stays paid.** Videos upload straight from the browser to Mux and play through signed
  tokens that only enrolled learners, the course owner and admins receive.
- **Swappable AI providers.** The tutor, summaries and quizzes call one interface; switching between
  OpenAI, Gemini, Claude and Groq is a config change. The tutor answers from the lesson's transcript.
- **Verifiable certificates.** PDFs are generated on the server, and the QR code on each one links
  to a public page that confirms it's genuine.

The full technical overview, project layout and local setup are in **[ENGINEERING.md](ENGINEERING.md)**.

## Notes

- The courses, learners and reviews are seeded demo data, and every lesson plays the same short
  placeholder video.
- The API runs on Render's free tier, so the first request after a quiet period can take a few
  seconds.
