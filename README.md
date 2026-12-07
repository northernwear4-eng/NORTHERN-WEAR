# North Wear

Bespoke tailoring platform for a tailoring house in Northern Nigeria: a shop with AI photo try-on, an academy, careers, and an admin dashboard that runs all of them.

**Stack:** React 18 + Vite · Express + MongoDB (Mongoose) · TanStack Query · Zustand · React Hook Form + Zod · SCSS modules · Framer Motion

```
client/   React app (Vite)
server/   Express API
shared/   Zod schemas and enums used by both
```

## Build status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: monorepo, design system, layouts, auth, roles, seed | ✅ Done |
| 2 | Catalogue and AI try-on | ✅ Done |
| 3 | Configurator, measurements, cart, Paystack checkout, orders, booking | ✅ Done |
| 4 | Academy: programmes, cohorts, enrolment and instalments, student workspace, grading, QR attendance, certificates | ✅ Done |
| 5 | Careers: roles, applications with portfolios, applicant tracker, hiring into staff | ✅ Done |
| 6 | Analytics, site content and settings, search and notifications, journal, emails, SEO, accessibility, performance, end-to-end tests, deployment | ✅ Done |


## Getting started

Requirements: Node 20+.

```bash
npm install
cp server/.env.example server/.env    # works as-is for local development
cp client/.env.example client/.env
npm run dev                           # API on :5000, web on :5173 (Vite picks the next free port if 5173 is taken)
```

### The database

`MONGO_URI=memory` (the default in `.env.example`) starts a local MongoDB through `mongodb-memory-server`. Data is kept in `server/.data/`, so it survives restarts. The first run seeds demo data automatically.

- **First run downloads MongoDB (about 600 MB).** On a slow connection, either:
  - point to a `mongod` you already have: `MONGOMS_SYSTEM_BINARY=C:\path\to\mongod.exe`, or
  - use MongoDB Atlas: set `MONGO_URI=mongodb+srv://...` and run `npm run seed`.
- `npm run seed` wipes and reseeds the database. It refuses to run when `NODE_ENV=production` unless you pass `-- --force`.

### Demo accounts

All use the password in `SEED_ADMIN_PASSWORD` (default `NorthWear2026`).

| Email | Roles |
|---|---|
| admin@northwear.test | admin, staff, customer |
| tutor@northwear.test | tutor, staff |
| staff@northwear.test | staff |
| amina@northwear.test | customer, student |
| ibrahim@northwear.test | customer, applicant |
| zainab@northwear.test | customer |

### Emails in development

With no `SMTP_HOST` set, emails are not sent. The server logs each one with its link (verify email, reset password), so you can click through those flows locally.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API and web together |
| `npm run seed` | Reset demo data |
| `npm test` | API tests (Jest + Supertest) and client tests (Vitest) |
| `npm run e2e` | Browser tests of the four main journeys (Playwright, uses your installed Chrome) |
| `npm run test:a11y` | axe-core WCAG 2.1 AA audit of public, account and admin pages, desktop and 360px, light and dark |
| `npm run test:lighthouse` | Lighthouse (mobile) against the production build; see [Testing](#testing) |
| `npm run lint` | ESLint across the repo |
| `npm run build` | Production build of the client |

## Useful pages

- `/collections`: the shop, with filters in the URL, infinite scroll and quick view; `/styles/:slug`, `/fabrics`
- `/try-on`: the Try-On Studio (also opens as a sheet from any "Try it on" button)
- `/account/try-ons`: your looks, and "Delete all my try-on photos"
- `/admin/styles`, `/admin/fabrics`, `/admin/collections`, `/admin/try-on-assets`: catalogue management (admin and staff)

- `/customise/:style`: the designer (fabric, options, monogram, live price and sketch); `/cart`, `/checkout`, `/checkout/complete`
- `/book`: book a consultation, measurements, a fitting or a home visit (guests welcome)
- `/account/orders`, `/account/orders/:id` (live timeline, pay balance, add measurements, review), `/account/measurements`, `/account/saved-designs`, `/account/wishlist`, `/account/appointments`
- `/admin/orders` (Kanban board and table), `/admin/orders/:id`, `/admin/appointments`, `/admin/customers`, `/admin/reviews`; `/admin/payments` for admins

- `/academy`, `/academy/:programme`, `/academy/enrol/:cohortId` (four steps, autosaved), `/verify/:certNo` (public certificate check)
- `/account/learning` and `/learn/:enrolmentId`: the student workspace (overview, lessons, assignments, attendance pass, certificate); `/account/certificates`
- `/admin/cohorts`, `/admin/cohorts/:id` (roster, register with QR scanning, waitlist), `/admin/grading`: admins and tutors (tutors see only their own cohorts)
- `/admin/programmes`, `/admin/programmes/:id` (details, lessons, assignments, cohorts), `/admin/enrolments`, `/admin/certificates`: admins

- `/careers`, `/careers/:role`, `/careers/apprenticeship`, `/careers/apply/:role` (three steps, autosaved; `talent-pool` for "no role yet"); `/account/applications`: where each application stands
- `/admin/applicants` (drag-and-drop board, applicant drawer, scheduling, stage emails), `/admin/jobs`, `/admin/staff`: admins

- `/about`, `/contact` (form with a spam trap; copies go to the business and the sender), `/faq` (search, topics in the URL), `/blog` and `/blog/:slug` (the journal)
- `/admin/content`: home page wording and sections, the announcement bar, journal stories (Markdown with preview and autosaved drafts), testimonials and FAQ (drag-free reordering with arrow buttons), and contact messages. Admins.
- `/admin/settings`: business details, opening hours, try-on allowances and packs, deposit and delivery, academy director, and previews of every email with "send me a test". Admins.

- `/styleguide`: every UI component, both themes, plus a multi-step form that autosaves and survives a refresh
- `/admin`: dashboard; `/admin/users` for roles (sign in as the admin)
- `/account`: profile, password, notifications, sign out everywhere

## How the site's content and settings work

Everything a manager would want to change without a developer lives in `/admin/content` and `/admin/settings`, stored as documents in the `settings` collection (one per key, validated by the same Zod schema on both sides; see `shared/src/schemas/site.js`). Defaults live in `server/src/services/siteSettings.js`, so a fresh database works before anyone saves anything.

- The public site reads `GET /content/site` (business details, hours, home page wording, whether try-on packs are on sale). The client keeps the last copy in `localStorage`, so the address and opening hours never flash from placeholder to real.
- Opening hours drive the "Open now · until 18:00" labels (Kano time), the booking calendar and the LocalBusiness data for search engines.
- The announcement bar remembers that a visitor closed it, per message: change the text and everyone sees it again.
- **Try-on packs:** when the free daily try-ons run out, signed-in customers can buy a pack through Paystack. Credits are added only by the verified webhook, once per payment (a repeated webhook is ignored), and are used after the free daily allowance. Switch packs off in Settings → Try-on.

## Search and notifications (admin)

- **Search** (top bar, or press `Ctrl K` or `/`): orders by number, name, email or phone; customers; students; applicants; certificates. What you can find follows your roles: tutors see only their own students. Arrow keys move, Enter opens.
- **The bell** shows the last 14 days of new orders, bookings, reviews to approve, applications, contact messages, low-stock fabrics and work to grade, again by role. Nothing is stored: the list is built from what happened, and opening the bell marks it as seen. It refreshes every minute.

## Dashboard

Admins get **The business**: money received in the period (7 days, 30 days, 90 days or 12 months) split into tailoring, academy fees and try-on packs, compared with the period before; orders and average order; enrolments; new customers; where open orders sit right now; best-selling styles; and applicants by stage. The chart has a table view, and the colours are checked for colour-blind readers. Staff and tutors see the workshop and academy numbers relevant to them.

## SEO and link previews

- `/sitemap.xml` and `/robots.txt` are built by the API from what is published right now (styles, collections, fabrics, programmes, open roles, journal stories). The dev server and `vite preview` proxy both.
- Every page sets its title, description, canonical URL and Open Graph tags. Detail pages add structured data: `Product` (styles), `Course` (programmes), `JobPosting` (open roles), `Article` (stories), `FAQPage`, `BreadcrumbList`, and `LocalBusiness` on the home page.
- WhatsApp, Facebook, X and LinkedIn don't run JavaScript, so link previews come from the API: `/api/v1/share?path=/styles/kano-babban-riga` returns the page's meta tags, and `/api/v1/og/style/kano-babban-riga.jpg` draws a 1200×630 card (photo, name, price) on the fly, kept under WhatsApp's 300 KB limit. `client/vercel.json` sends crawler user agents to the share page; people get the app.

## How AI try-on works

1. The browser compresses the photo (about 1600 px), asks the API for a signed upload, and uploads **straight to storage** with a real progress bar. With Cloudinary configured that is Cloudinary (private, `authenticated` type); without it, a local endpoint that checks a signed token, re-encodes the image and strips EXIF (including GPS).
2. `POST /tryon/jobs` checks consent, photo ownership and the daily quota, picks the garment image (the exact fabric if we have one, otherwise the style's default, flagged "shown in the closest available fabric"), and queues the job. The same photo and garment within 24 hours returns the earlier result.
3. A background worker (Agenda) submits to the provider, polls every 2 s for up to 90 s, retries once on a temporary error, then **copies the result into our own storage** (provider links expire).
4. The browser follows the job over **Server-Sent Events**, falling back to polling. Closing the studio never cancels the job: a small pill shows progress and a toast says when it is ready. Signed-in customers who have left get an email.

**Providers.** `mock` (default, no key) composites the garment onto the photo with a "preview" label, so every flow works locally. `fashn` uses [FASHN AI](https://docs.fashn.ai): set `FASHN_API_KEY`. Set `PUBLIC_API_URL` to receive webhooks; without it the worker polls.

**Quotas.** Guests get 2 a day (counted by a cookie, plus a looser per-IP ceiling, because many people share a mobile carrier IP), signed-in customers get 10. Days reset at midnight in Lagos. Failed try-ons don't count. Change the limits in the `tryon.quota` setting.

**Privacy.** Photos are private and only served through short-lived signed URLs. Each job expires after 30 days (`TRYON_RETENTION_DAYS`); a daily job at 03:00 deletes the photos and keeps an image-free record for analytics. Customers can delete everything at once from their account.

## How orders and payments work

1. **Bag.** Anyone can fill a bag (guests by a cookie). Prices are recalculated from the catalogue every time the bag is read, and a line says so if a price has changed.
2. **Checkout** needs an account (the sign-in modal opens; the bag comes along). One page, five sections: contact, pickup or delivery, measurements (a saved profile, a new one, "I'll send them later", or a visit), pay in full or a deposit (`orders.depositPct`, default 50%), then review. Everything is pre-filled from the account and autosaved.
3. `POST /checkout` re-prices on the server, checks the total the customer saw (`PRICE_CHANGED` if not), re-checks any visit slot, and starts a payment. **No order exists yet.**
4. **The order is created only when the payment provider's webhook arrives and its signature checks out.** Paystack signs the raw body with HMAC SHA-512 (`x-paystack-signature`). The amount must match; the same event twice does nothing (unique payment reference). A job every 5 minutes asks Paystack directly about any payment still pending, in case a webhook was lost.
5. The confirmation page waits for that and then shows the order. Tracking pages follow changes over Server-Sent Events, so moving a card on the admin board updates the customer's page straight away.
6. Workshop rules: no cutting before measurements arrive, and no "delivered" while a balance is due. A balance can be paid online from the order page or recorded at the counter (cash, transfer, POS) by staff.

**Setting up Paystack.** Put your keys in `server/.env` (`PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`). In the Paystack dashboard set the webhook URL to `https://<your-api>/api/v1/webhooks/paystack`. To receive webhooks on your own machine, run a tunnel such as `cloudflared tunnel --url http://localhost:5000` or `ngrok http 5000` and use its HTTPS address. Without keys the **mock provider** is used: a test card sheet whose "Pay" button sends a signed event through the same webhook code, so every flow can be tried locally.

**Delivery fees** come from the `orders.delivery` setting (Kano, the rest of Nigeria, and a free-delivery threshold).

**Emails.** Order confirmation, every stage change (customers can turn these off), balance received, measurement reminders (after 2 days, then every 3 days, up to 3), booking confirmation, and reminders 24 hours and 2 hours before each appointment.

## How the academy works

1. **Enrolment.** Pick a cohort, add your details, choose to pay in full or in instalments (the programme sets how many parts; amounts round to ₦500 and the first part is due today). Paying needs an account, but the form is kept across sign-in and refreshes.
2. **The seat is confirmed only by the payment webhook**, the same as orders. The first payment activates the enrolment, takes a seat and emails a welcome with the timetable. If the cohort fills, people can join a waitlist. Adding seats, or a student withdrawing, emails everyone on it.
3. **Instalments.** Reminders go out 3 days before, on the day and 3 days after a missed due date (a daily job at 09:00 Kano time). After a missed instalment there is a 7-day grace period (`ACADEMY.GRACE_DAYS`). After that, unstarted lessons pause until the student pays. Nothing already done is taken away. Admins can record cash, transfer or POS payments.
4. **The workspace.** Lessons go week by week, and videos resume where you stopped. Pattern lessons include a printable A4 sheet with a test square. Assignments take up to 8 photos and can be reordered. Students get a QR attendance pass.
5. **Grading.** Tutors score each line of the rubric, write feedback, then grade the work or send it back for changes. The student is emailed either way. Earlier attempts are kept.
6. **Attendance.** Tutors scan passes with a phone camera (`BarcodeDetector` where the browser has it, otherwise jsQR), or tick students off a list. Passes are HMAC-signed, so they can't be forged from an enrolment ID.
7. **Certificates issue themselves.** After every grade, attendance mark and payment, the rule engine checks the programme's rules:
   - minimum attendance;
   - every practical at the pass mark;
   - a graded final project;
   - fees paid in full.

   When everything passes, it issues `NWA-YYYY-NNNN` with a grade (Distinction 80%+, Merit 65%+, otherwise Pass) and emails the student. The student's workspace celebrates once. Each certificate is an A4 landscape PDF with a QR code that opens `/verify/<number>`. That page shows valid or revoked, and is rate-limited. Admins can issue a certificate by hand with a reason, revoke one with a reason that shows on the verification page, or reinstate it.

Tutors are users with the `tutor` role who are added to a cohort. The seeded tutor teaches every demo cohort. The demo data includes:
- a running Masterclass with 7 students, attendance and work waiting to be graded, and one student behind on fees;
- four Foundations graduates, one of whose certificates (NWA-2026-0004) is revoked;
- a full cohort with people on its waitlist.

Lesson videos in the seed are public sample clips.

## How careers works

1. **Applying.** Three steps: about you; your work (3 to 10 photos, an optional PDF CV, a skills checklist and an optional Academy certificate number); then check and send. Everything is saved in the browser as you go, so a refresh or a closed tab picks up where you left off. Photos upload the moment they are added, before sign-in. Sending needs an account; the form waits for you across sign-in.
2. **Verified Graduates.** A certificate number is checked as soon as you leave the box (or press Enter). A valid certificate that belongs to you (same account, or the same name) adds a Verified Graduate badge. A revoked one, or someone else's, doesn't block the application, but it is flagged for the team to look at.
3. **The board.** Applied → Shortlisted → Practical test → Interview → Offer → Hired, plus "Not this time". Drag a card, use the keyboard grip, or pick from "Move to…". Moves show instantly and roll back if the server refuses. Each move can email the applicant using the template for that stage, edited under "Stage emails". There is a switch for moving people quietly.
4. **The drawer.** Portfolio with a lightbox (arrow keys), CV download, certificate check, a 1–5 rating, private notes, the stage history and any other applications from the same person.
5. **Scheduling.** Practical tests and interviews are booked into the same staff calendar as customer appointments, so they never clash with fittings. Booking one moves the applicant to that stage and emails them the time. Customers can't book these types.
6. **Hiring.** Only "Mark hired" puts someone in Hired: it asks for a job title and skills, creates their Staff record, gives them the `staff` role and sends the welcome email. Hired people leave the board after 60 days, as do the declined.

One application per role. The talent pool takes anyone who isn't sure which role fits, and can be joined again later. Portfolio photos are stored under random names; CVs are private and only the applicant and admins can download them. Each open role has JobPosting structured data for search engines.

The demo data has nine applicants across every stage, including Amina (Verified Graduate, shortlisted), Sadiq (applied with the revoked NWA-2026-0004, so flagged), Ibrahim (interview booked) and Kabiru (offer, ready to hire).

## How auth works

- **Access token:** a 15-minute JWT, kept in memory only and sent as `Authorization: Bearer`.
- **Refresh token:** a random 7-day token in an httpOnly cookie scoped to `/api/v1/auth`. Only its SHA-256 hash is stored.
- **Rotation:** every refresh issues a new token. Presenting an old one revokes that login's whole token family and signs the user out everywhere. A 10-second grace window keeps two tabs refreshing at once from tripping this.
- **Password change or reset** signs out every other device.
- **Guests are never blocked.** Actions that need an account call `useRequireAuth()(action, { reason })`. That opens a sign-in modal and runs the action afterwards, with the page and form state unchanged.

## API conventions

Base path `/api/v1`. Success: `{ success: true, data, meta? }`. Error: `{ success: false, error: { code, message, fields? } }`. `fields` maps form fields to messages, and the client shows them inline.

Phase 1 endpoints:

```
GET   /health
POST  /auth/register | login | refresh | logout | logout-all | verify-email | resend-verification | forgot-password | reset-password
GET   /auth/me
PATCH /users/me             POST /users/me/password
GET   /content/testimonials GET  /content/faqs
POST  /newsletter
GET   /admin/stats          GET  /admin/users        PATCH /admin/users/:id/roles
```

Phase 2 endpoints:

```
GET   /styles  /styles/filters  /styles/:slug  /collections  /collections/:slug  /fabrics  /fabrics/:slug

GET   /tryon/quota              POST /tryon/upload-signature        GET|DELETE /tryon/photo
POST  /tryon/jobs               GET  /tryon/jobs?mine=true          GET  /tryon/jobs/:id
GET   /tryon/jobs/:id/stream    POST /tryon/jobs/:id/feedback       PATCH /tryon/jobs/:id
POST  /tryon/jobs/:id/add-to-cart                                   DELETE /tryon/jobs/:id
DELETE /tryon/photos            POST /tryon/webhook/:provider

POST  /uploads/local            GET  /files/*  (signed)             GET  /media/*

/admin/catalogue/styles | fabrics | collections   GET list · GET/PUT/DELETE :id · POST
/admin/catalogue/tryon-assets                     GET · POST · PUT/DELETE :id
GET   /admin/catalogue/options  POST /admin/catalogue/uploads/signature  GET /admin/catalogue/tryon/stats
```

Phase 3 endpoints:

```
GET|DELETE /cart       POST /cart/items      PATCH|DELETE /cart/items/:id
GET|POST /measurements PUT|DELETE /measurements/:id   POST /measurements/:id/default
GET /wishlist          PUT|DELETE /wishlist/:styleId  POST /wishlist/merge
GET|POST /designs      PATCH|DELETE /designs/:id
GET|PUT|DELETE /drafts/:key

GET  /checkout         POST /checkout
GET  /payments/:ref    POST /payments/:ref/cancel     POST /payments/:ref/mock (development)
POST /webhooks/paystack   (raw body, signature checked)

GET  /orders           GET /orders/:id       GET /orders/:id/stream (SSE)   GET /orders/:id/invoice.pdf
POST /orders/:id/measurements                POST /orders/:id/pay-balance

GET  /appointments/slots   POST /appointments   GET /appointments/mine   POST /appointments/:id/cancel
GET  /styles/:slug/reviews POST /reviews        POST /reviews/upload-signature

/admin  GET commerce/stats · staff
        GET orders (?format=csv) · orders/board · orders/:id · orders/:id/invoice.pdf
        POST orders/:id/status · orders/bulk-status · orders/:id/notes · orders/:id/measurements · orders/:id/payments · orders/:id/photos/signature
        PATCH orders/:id
        GET|POST appointments   PATCH appointments/:id
        GET customers · customers/:id
        GET reviews   PATCH|DELETE reviews/:id
        GET payments (?format=csv)            (admin only)
```

Phase 4 endpoints:

```
GET  /academy/programmes   GET /academy/programmes/:slug   GET /academy/cohorts/:id
POST /academy/cohorts/:id/enrol   POST|DELETE /academy/cohorts/:id/waitlist
GET  /verify/:certNo       (public, rate-limited)

GET  /learn   GET /learn/:id   GET /learn/:id/lessons   PATCH /learn/:id/lessons/:lessonId (progress)
GET  /learn/:id/lessons/:lessonId/pattern.pdf   GET /learn/:id/assignments
POST /learn/:id/uploads/signature   POST /learn/:id/assignments/:assignmentId/submission
GET  /learn/:id/attendance (QR pass)   POST /learn/:id/pay
GET  /certificates/mine    GET /certificates/:certNo/pdf

/admin/academy  GET stats · tutors
        programmes: GET · POST · GET|PUT|DELETE :id · POST :id/lessons · POST :id/assignments   (writes admin only)
        PUT|DELETE lessons/:id · assignments/:id                                              (admin only)
        cohorts: GET · POST · GET|PUT :id · GET|PUT :id/attendance · POST :id/attendance/scan
        enrollments: GET · GET :id · PATCH :id · POST :id/payments                             (writes admin only)
        submissions: GET · GET :id · POST :id/grade
        certificates: GET · GET candidates · POST · POST :id/revoke · POST :id/reinstate · GET :id/pdf   (admin only)
```

Phase 5 endpoints:

```
GET  /careers/jobs   GET /careers/jobs/:slug
POST /careers/uploads/signature   POST /careers/cv   POST /careers/certificate-check   (guests welcome)
POST /careers/applications   GET /careers/applications/mine   GET /careers/applications/:id/cv

/admin/careers  (admin only)
        jobs: GET · POST · GET|PUT|DELETE :id
        GET board · GET applications · GET|PATCH applications/:id
        POST applications/:id/status · POST applications/:id/appointments · POST applications/:id/hire
        GET slots · GET|PUT stage-emails · GET staff · PUT staff/:id
```

Tests never use real outside services: with `NODE_ENV=test`, Cloudinary, SMTP, Paystack and try-on keys from `.env` are ignored, so the suite runs offline against local storage, the mock payment provider and logged emails.

Phase 6 endpoints:

```
GET  /content/site   GET /content/posts   GET /content/posts/:slug   POST /content/contact
GET  /tryon/credit-packs   POST /tryon/credits
GET  /share?path=…   GET /og/:kind/:slug.jpg        (kind: style, collection, fabric, programme, job, post, page)
GET  /sitemap.xml    GET /robots.txt                 (at the site root, not under /api/v1)

/admin/desk  (admin, staff, tutor; results follow your roles)
        GET search?q= · GET notifications · POST notifications/seen
/admin/site  (admin only)
        GET settings · PUT settings/:key
        posts: GET · POST · GET|PUT|DELETE :id
        testimonials, faqs: GET · POST · PUT|DELETE :id · PUT order
        GET messages · PATCH messages/:id
        GET analytics?period=7d|30d|90d|12m
        GET emails · GET emails/:name · POST emails/:name/test
```

To run a second API (for example against a different database) behind the dev client, start it on another port and run Vite with `API_PROXY=http://localhost:<port>`.

## Testing

| Layer | Command | Notes |
|---|---|---|
| API | `npm test -w server` | Jest + Supertest against an in-memory MongoDB. Real credentials in `.env` are ignored. |
| Client | `npm test -w client` | Vitest + Testing Library: forms, search, the Markdown renderer, payments UI and more. |
| Journeys | `npm run e2e` | Playwright in Chrome: try a style on and order it, design and check out, enrol and pay, apply with a portfolio. |
| Accessibility | `npm run test:a11y` | axe-core, WCAG 2.1 AA, ~40 pages × desktop/phone × light/dark. Report in `test-results/a11y-report.json`. |
| Prerendering | `npm run test:prerender` | Builds against a throwaway API and checks the prerendered pages in Chrome: content and data in the HTML, React attaches to all of them without redrawing (in a browser with dark mode and stale saved data), readable with JavaScript blocked, scroll position kept, app-shell pages still work. |
| Performance | `npm run test:lighthouse` | Lighthouse mobile on 8 public pages, median of 3 runs (`LH_RUNS`); fails under 90. Warns when the machine is too slow for the numbers to mean much. |

The browser tests start their own API (`e2e/start-api.mjs`): a fresh in-memory database seeded with the demo data, on ports 5190/5191. **It never reads `server/.env`** (it loads `e2e/e2e.env` instead) and strips any external credentials from the environment, so no real database, email, payment, upload or try-on service is touched. Locally, Playwright reuses those servers if they're already running; start them once to iterate quickly, restart for a clean database.

Lighthouse needs the prerendered production build: `PRERENDER_API=http://localhost:5000 npm run build`, then `API_PROXY=http://localhost:5000 npm run preview -w client` (serves `dist` on :4173 with `/api` proxied), then `npm run test:lighthouse`. (Port 5000 is your local API; any running API with the demo data will do.) Run it plugged in: on battery a laptop benchmarks several times slower and every score drops with it (the script prints the benchmark as `cpu`).

### Performance: what's done and where it stands

What keeps first visits light:

- **Each page is its own chunk.** The HTML starts fetching the opened page's code, and on `/` the first hero photo, while the main bundle downloads. Without that, the page chunk waits for the whole bundle to download and run. `client/build/routePreload.js` builds that table from `src/routes.jsx` at build time, so new public routes are covered automatically. A unit test fails if the router is ever reshaped so the table comes out empty.
- **Unused UI isn't shipped.** Our components, hooks and helpers are marked side-effect-free for Rollup (`vite.config.js`), so importing `Button` from the `ui` barrel doesn't pull in `Select`, `Checkbox` or the image compressor.
- **Extras load later.** Animation features and the sign-in modal load after first paint. The hero's entrance is plain CSS, and only the photo you can see is fetched at high priority.
- **Caching and sizes.** Hashed assets are cached for a year (`client/vercel.json`). Link-preview images are JPEG and stay under 300 KB.

Measured on the development laptop, plugged in (Lighthouse mobile: Moto G Power, slow 4G, 4× CPU slowdown, CPU benchmark about 1,400), single runs:

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT |
|---|---|---|---|---|---|---|
| `/` | 77 | 100 | 100 | 100 | 3.2 s | 620 ms |
| `/collections` | 81 | 100 | 100 | 100 | 3.8 s | 360 ms |
| `/styles/kano-babban-riga` | 86 | 100 | 100 | 100 | 3.6 s | 250 ms |
| `/academy` | 84 | 100 | 100 | 100 | 3.5 s | 330 ms |
| `/careers` | 85 | 100 | 100 | 100 | 4.0 s | 180 ms |
| `/blog` | 88 | 100 | 100 | 100 | 3.3 s | 240 ms |
| `/about` | 90 | 100 | 100 | 100 | 3.4 s | 160 ms |
| `/faq` | 92 | 100 | 100 | 100 | 3.2 s | 120 ms |

Accessibility, best practices and SEO are 100 everywhere. Performance meets the 90 target on `/about` and `/faq` only. What holds the rest back is **LCP, about 3.2–4 s**: pages are rendered in the browser, so the headline or hero photo can only paint after about 170 KB (gzipped) of JavaScript has downloaded and run. The remaining step to 90 on every page is to **prerender the public pages at build time** (or render them on the server), so the HTML arrives with the headline already in it.

## Deployment

The web app goes to **Vercel**, the API to **Render**, the database to **MongoDB Atlas**, photos to **Cloudinary**, payments through **Paystack**.

1. **Atlas:** create a cluster (the Frankfurt or Cape Town region is closest), a database user, and allow Render's outbound IPs (or 0.0.0.0/0 with a strong password). Copy the `mongodb+srv://` string.
2. **Render (API):** New → Blueprint, point it at this repo; `render.yaml` defines the service. Fill in the secrets it asks for (`MONGO_URI`, `CLIENT_URL`, `CORS_ORIGINS`, `PUBLIC_API_URL`, SMTP, Cloudinary, Paystack, FASHN). `JWT_ACCESS_SECRET` is generated. Use a paid instance: the free one sleeps, which stalls try-on jobs and payment reminders. Then run the seed once from Render's shell only if you want the demo data (`npm run seed -w server -- --force`), never against a database with real customers.
3. **Vercel (web):** import the repo with **Root Directory = `client`**. `client/vercel.json` builds from the monorepo root and rewrites `/api/*`, `/sitemap.xml` and `/robots.txt` to the API, and sends link-preview crawlers to the share pages. **Replace `northwear-api.onrender.com` in `client/vercel.json` with your Render URL.** Leave `VITE_API_URL` empty: the rewrite keeps the API same-origin, so the refresh cookie works with `COOKIE_SAMESITE=lax`. **Set `PRERENDER_API` to your Render URL** (e.g. `https://northwear-api.onrender.com`) so the build prerenders the public pages; deploy the API first. Without it the site still works, every page just loads as the app (see [Prerendering](#prerendering-the-public-pages)).
4. **Paystack:** set the webhook URL to `https://<your-domain>/api/v1/webhooks/paystack` and use live keys on Render. The server refuses to start in production with the mock provider.
5. **Domain:** point the domain at Vercel; set `CLIENT_URL` and `CORS_ORIGINS` on Render to it. The sitemap, emails and link previews use `CLIENT_URL`.

If the API must live on a different site from the web app instead, set `VITE_API_URL` on Vercel, and `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` on Render.

- **Before launch:** fill in the real address, phone, WhatsApp number, social links and opening hours in **Admin → Settings** (the defaults are placeholders). Replace the demo photography (Unsplash) and the sample testimonials.
#   N O R T H E R N - W E A R  
 