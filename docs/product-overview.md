# Product overview: how the app works and what sets it apart

Written for: store owners and partners who want to understand what the app does, and developers who need the big picture.

This app is a website, a loyalty programme and a back-office for one neighbourhood supermarket (Super Market Calais). One codebase serves three groups of people: **visitors and customers**, **cashiers** and **admins**.

## 1. What the app offers

### For customers

| Feature | What the customer gets |
| --- | --- |
| Public store website | Opening hours with a live open/closed status, address, departments (`/rayons`), news, FAQ, legal pages. Works as a phone-friendly installable app (PWA). |
| Account | Sign-up with a one-time code sent by e-mail, password reset, profile page. |
| Digital loyalty card | A QR code on the phone. The cashier scans it at the till. No plastic card to lose. |
| Points and status | 1 € spent = 1 point. Status rises with lifetime points: Bronze (0), Silver (500), Gold (2 000), VIP (5 000). Points are worth 0.05 € each when redeemed. |
| Fresh arrivals and reservations | The store announces a delivery (for example fresh chicken). Customers reserve trays online, then collect them in store. They follow the reservation status in "Mes réservations". |
| Deals by e-mail | Marketing e-mails, only for customers who agreed. Every e-mail has an unsubscribe link. |
| Store alerts | Banners on the site for exceptional hours, closures or product recalls. A visitor can close a banner. |

### For cashiers

- A large customer search (name, first name, phone or e-mail) as the main screen.
- Scan the customer's QR code, or search by hand.
- Add a purchase: type the amount, see the points before confirming (for example `75,50 €` → `+75 points`), confirm.
- Redeem points as a discount.
- Create a customer account at the till.
- Correct a past transaction (edits are kept in history).
- Handle arrival reservations: mark as reminded, collected, cancelled or missed.
- Works on desktop, tablet and phone.

### For admins

Everything a cashier does, plus:

- **Live feed:** latest operations as they happen.
- **Analytics:** revenue, transaction counts and a 7-day trend. Totals are computed in the database.
- **Users:** invite cashiers and admins by e-mail, disable accounts.
- **Marketing:** build e-mail campaigns with images, pick an audience, schedule a send time. Campaigns go out automatically every minute at the planned time (Paris time).
- **News and alerts:** publish news posts and site-wide banners.
- **Arrivals:** create an arrival with products, stock, price and a reservation deadline. See reservations and expected versus collected revenue.
- **Settings:** store name, contact details, opening hours, closures, loyalty ratio.

## 2. How it works

### Architecture

```
Browser (customer / cashier / admin)
        │   no direct database access
        ▼
Next.js server  ── BFF layer: session check, role check, Zod validation
        │
        ▼
Domain + services   (pure TypeScript: points, tiers, reservation rules)
        │   ports (interfaces)
        ▼
Adapters            (Supabase repositories, Brevo e-mail, pg-boss jobs)
```

- **Hexagonal architecture.** Business rules live in `lib/<feature>/domain.ts` and `service.ts`. They know nothing about HTTP or Supabase. Supabase and Brevo sit behind interfaces in `adapters/`, so each part can be unit-tested and replaced.
- **The browser never talks to Supabase.** Every read and write goes through a Next.js route or server action.
- **Every request is checked in the same order:** valid session (`401` if not) → role (`ADMIN`, `CASHIER`, `CUSTOMER`) → Zod schema (`400` if invalid) → business logic. Roles come from the `profiles` table, never from user-editable metadata.
- **Row-level security** in the database is a second line of defence.
- **Bounded queries.** Lists are paginated. Metrics use SQL aggregates, never "load everything and loop".
- **One config file per feature.** Loyalty rules are in `lib/loyalty/config.ts`, arrivals in `lib/arrivals/config.ts`, alerts in `lib/alerts/config.ts`. Changing a business rule means changing one value.
- **One theme file.** `config/theme.json` drives all colours and radii. A new look is a config change, not a redesign.

### Main flows

**Purchase at the till**

1. Cashier searches or scans the customer's QR code (`LOYALTY:<customer id>`).
2. Cashier enters the amount. The app shows the points to be earned.
3. On confirm, the transaction is stored, points are added, and the status is recalculated from lifetime points.

**Reservation of an arrival**

1. Admin publishes an arrival with a reservation window and pickup date.
2. Customer reserves trays. Stock is decremented atomically, so two customers cannot take the last tray.
3. Status moves: `Réservée` → (`Client relancé`) → `Récupérée`, or `Annulée` / `Manquée`.
4. At the till, the cashier sees the customer's reservation next to the loyalty operation.

The customer and admin sides of arrivals are enabled by feature flags (`ARRIVALS_CUSTOMER_ENABLED`, `ARRIVALS_ADMIN_ENABLED`).

**Scheduled campaigns**

Background jobs run inside the Next.js process, using pg-boss (a job queue stored in Postgres). See [background-jobs.md](background-jobs.md).

### Stack and hosting

- Next.js (App Router, React Server Components first), TypeScript, Tailwind, Zod.
- Self-hosted Supabase (Postgres, auth, storage) on a VPS with Coolify. See [deployment-coolify.md](deployment-coolify.md).
- Brevo for e-mails. Vitest for tests.
- Customer data stays on the store's own server in the EU. See [gdpr-register.md](gdpr-register.md).

## 3. How it differs from existing solutions

The usual alternatives are: (a) a generic loyalty SaaS with a plastic or wallet card, (b) a big chain's app, (c) a simple website with no loyalty, (d) paper stamp cards.

| Topic | Typical existing solutions | This app |
| --- | --- | --- |
| Scope | Loyalty only, or website only. Several tools to glue together. | Website, loyalty, reservations, news, alerts and e-mail campaigns in one product with one login. |
| Fit to the store | Generic rules and vocabulary. | Built around one store's real needs: opening hours and closures, fresh arrivals with pickup, halal and local product departments, French interface. |
| Fresh arrivals | Not covered. Customers phone or turn up and find the shelf empty. | Online reservation with real stock, deadlines and a collection status. Less waste, fewer lost sales. |
| Cashier speed | Often needs a dedicated terminal or a separate screen. | Runs in any browser. Search-first screen, QR scan, points shown before confirming. |
| Customer card | Plastic card or an app to install from a store. | QR code in the browser or installable PWA. No app-store step. |
| Data ownership | Customer list held by the vendor, often locked in. | Data on the store's own server. The store owns its customer list and can export or move it. |
| Cost model | Monthly fee per store, per user or per contact. | No per-customer licence. Costs are the VPS and e-mail sending. |
| Rules and branding | Fixed by the vendor, or a paid upgrade. | Points ratio, tier thresholds and point value are config values. Theme is one JSON file. |
| Privacy | Vendor is a data processor with its own terms. | GDPR register, consent-based marketing, one-click unsubscribe, rate limiting, minimal data. |
| Local visibility | Not a goal of loyalty tools. | SEO built in: structured data, sitemap, one page per department and per news post, share previews. |
| Extensibility | Closed. | Layered code: a new feature is a new domain module plus an adapter. |

### What we can honestly claim

- One product for the store's whole customer relationship, not only points.
- Fresh-arrival reservations tied to the same customer account and till.
- Full data ownership and EU hosting.
- Fast cashier workflow on ordinary hardware.
- Rules and look changeable without touching component code.

### What we should not claim

- No native iOS/Android app. It is a PWA.
- No multi-store management yet. The app is built for one store.
- No online payment or delivery. Reservations are paid at pickup.
- Cheaper than every SaaS in every case: the store (or us) must run and maintain the server.

## 4. Where to look in the code

| Need | Location |
| --- | --- |
| Loyalty rules and tiers | `lib/loyalty/config.ts`, `lib/loyalty/domain.ts` |
| Auth and roles | `lib/auth/`, `lib/loyalty/api-auth.ts` |
| Arrivals and reservations | `lib/arrivals/`, `supabase/arrivals.sql` |
| Campaigns and jobs | `lib/marketing/`, `lib/jobs/` |
| Database schema | `supabase/*.sql` |
| API routes | `app/api/` |
| Theme | `config/theme.json`, `lib/theme/` |
| Project rules | `AGENTS.md` |
