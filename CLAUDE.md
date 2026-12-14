# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project context

Custom single-brand online store for **Malikah Bridal Studio**, a Pakistani bridal and formal wear shop based in **Australia**.

> Brand spelling is **Malikah** (confirmed by the client's logo, `docs/logofor malikah bridel.jpeg`). Logo files: `e-commerece-frontend/public/brand/malikah-logo.png` (transparent, navy letters, for light backgrounds), `malikah-logo-navy.png` (original on navy); browser-tab icons `src/app/icon.png` / `apple-icon.png` (the crown). Component: `shared/components/Logo` (`size="sm" | "md" | "lg"`).

Key business facts:

- **Market:** Pakistani bridal and festive wear. Customers shop for occasions like Nikah, Mehndi, Barat, Walima, Eid and formal events. Never use Indian-festival content (Diwali, Karwa Chauth, Navratri) or copy text, images or code from reference sites. KALKI Fashion, LAAM and Nameera by Farooq are **layout/UX references only**.
- **Base currency:** AUD. Prices are GST-inclusive (10% GST) for Australian orders. International (export) orders are GST-free.
- **Ships worldwide**, with shipping rates and free-shipping limits set per country/zone.
- **The owner is non-technical.** Every admin screen must be simple, with clear labels, sensible defaults and no jargon. If he can't use a feature without help, it isn't done.
- **Payments:**
  - Square, which is linked to his physical shop, for AUD orders
  - Stripe for non-AUD orders, charged in the customer's currency
  - PayPal for everyone

## Repository layout

Monorepo with no workspace tooling: two independent npm projects.

| Folder | Stack | Dev port |
|---|---|---|
| `e-commerece-frontend` | Next.js 16 (App Router, React 19), Tailwind v4 | 3001 |
| `e-commerece-backend` | NestJS 12 + Prisma 7 (Postgres) | 3000 |

Each has its own `package.json`, `node_modules`, and lint/test setup. Always `cd` into the relevant folder before running commands.

The admin panel lives **inside the frontend** under `/admin`. There is no separate admin app.

## Commands

### Frontend (`e-commerece-frontend`)

```bash
npm run dev      # next dev -p 3001
npm run build
npm run start    # next start -p 3001
npm run lint     # eslint
```

No test runner is configured yet.

### Backend (`e-commerece-backend`)

```bash
npm run start:dev    # nest start --watch
npm run build        # nest build
npm run lint         # oxlint src/ test/
npm run format       # prettier --write src/**/*.ts test/**/*.ts

npm run test         # vitest run (unit, *.spec.ts)
npm run test:watch
npm run test:cov
npm run test:e2e     # *.e2e-spec.ts against <db>_test (auto-created, migrated, seeded)

# single test file
npx vitest run src/path/to/file.spec.ts
```

Prisma (schema at `prisma/schema.prisma`, generator output `src/generated/prisma`, which is gitignored and must be regenerated after install or schema changes):

```bash
npx prisma generate
npx prisma migrate dev --name <describe_change>
npx prisma studio
```

The backend's `.claude/skills` directory has Prisma 7 skills (`prisma-cli`, `prisma-client-api`, `prisma-orm-setup`, `prisma-driver-adapter-implementation`, etc.). Prefer them over general Prisma knowledge: this project uses Prisma 7 with the driver-adapter API (`@prisma/adapter-pg`), not the legacy pattern.

## Golden rules (apply to every task)

1. **Money is always an integer in cents.** Never use floats for money. Never store or pass formatted strings like `"$219"`.
   - Product, variant, shipping and coupon amounts are stored in **AUD cents, GST-inclusive**.
   - Every money value that crosses the API is `{ amount: number, currencyCode: string }`.
   - The frontend formats money in **one helper only** (`formatMoney`). Components never format prices themselves.
2. **The server is the source of truth for prices.** The cart lives in the database, keyed by a cookie token. Never trust a price, total, discount or shipping amount sent by the browser. Always recalculate on the server.
3. **One pricing service.** Currency conversion, coupons, shipping, GST and totals are calculated in a single backend `PricingService`. Cart and checkout both use it. Never duplicate pricing logic.
4. **Orders are snapshots.** When an order is created, copy product name, SKU, size, colour, image, unit price and address into the order. Never read live product data to display a past order.
5. **Stock changes happen in a transaction**, together with order creation. Never let stock go below zero.
6. **Payment webhooks are idempotent.** The same webhook delivered twice must not change anything the second time. Look up `Payment.providerPaymentId` first.
7. **Secrets only in `.env`.** Never hardcode API keys, and never commit `.env`. Add every new variable to `.env.example` with a placeholder.
8. **Schema changes go through migrations** (`prisma migrate dev`). Never edit the database by hand. Never use `db push` outside throwaway experiments.
9. **Original content only.** Never copy text, images, product data or code from KALKI or any other reference site.

## Domain model (see `prisma/schema.prisma`)

### Catalog

- **Product** has many **ProductVariant** rows (one per size × colour, each with its own SKU and stock) and many **ProductImage** rows. `Product.price` is the default price; `ProductVariant.price` overrides it when set. `compareAtPrice` set means "on sale".
- Extra product fields:
  - `badge` for card labels like "New This Week"
  - `tags` for search and smart rules
  - `deliveryDays` for made-to-order items
  - `salesCount` for "Best selling" sort; increment it only when an order is paid
- **SizeGuide** is shared across products.

### Category vs Collection

These are **different** concepts. Don't merge them.

- **Category** is what a product *is*. Each product has exactly one. It's a tree (e.g. Suits → Sharara) used for breadcrumbs, the category filter and Google product data.
- **Collection** is how products are *grouped* for shoppers. A product can be in many. URL: `/collections/[slug]`.
  - `MANUAL` collections use the `CollectionProduct` join table, sorted by `sortOrder`.
  - `SMART` collections use `CollectionRule` rows, combined with AND when `matchAllRules` is true and OR when it is false. Smart collections are **calculated at query time**, never stored as product lists.
  - There must be **exactly one function** that converts a collection's rules into a Prisma `where` filter (in the collections module). Collection pages, filter counts, sitemaps and the Meta feed all reuse it.

### Filters

`Attribute` → `AttributeValue` → `ProductAttributeValue`. These power filters like Fabric, Work, Occasion and Print. The owner creates new attributes from admin, so never hardcode filter types. Size and colour come from variants. `Collection.filterAttributeIds` limits which filters a collection page shows; empty means all filterable attributes.

### Content and navigation

- **Page** with ordered **PageSection** rows. Section types:
  - `RICH_TEXT`, `HERO_BANNER`, `IMAGE_WITH_TEXT`, `FAQ`
  - `COLLECTION_GRID` and `PRODUCT_CAROUSEL` (products from one collection)
  - `COLLECTION_TILES` (several collections as image tiles)
  - `VIDEO_BANNER` (wide videos, banner style) and `VIDEO_SHOWCASE` ("Trending": tall reels, up to 50). Each block **owns its videos** (`Video.sectionId`, saved together with the block via `videos: [...]` on the section DTO, which replaces the block's list), so a page can have several trending blocks with different videos. There is no separate Videos screen or `/api/videos`.
  - `PROMO_BANNERS` ("Side-by-side banners": 1 to 4 promotion banners, two per row, a single one full width). Same ownership pattern: `PromoBanner.sectionId`, saved with the block via `banners: [...]` on the section DTO. The Banners screen now only has the big top banners (`home_hero`); there is no `home_promo` placement any more.
  - `STORE_MAP` ("Map and address"): the block has no data of its own (only an optional heading). It shows `StoreSettings.storeAddress` + `mapLatitude`/`mapLongitude` and renders nothing until those are filled in. The footer's "Visit us" column shows only the address and a "Get directions" link (no map there); both use `modules/shop/lib/store-map.ts` (Google's keyless embed + directions link). In admin Settings the owner pastes one box, `"lat, lng"`, copied from Google Maps.
- The **homepage is the Page with slug `home`**. It is rendered from its sections, not hardcoded.
- **Menu** (`main`, `footer`) with a **MenuItem** tree. Item types are `COLLECTION`, `CATEGORY`, `PAGE`, `URL` and `HEADING`; `HEADING` is a group title in the mega menu.
- **Banner**, **Faq**, and **StoreSettings** (a single row with `id = 1`: WhatsApp number, social links, announcement bar, Meta Pixel ID, GA ID, GST rate).

### Currency

`Currency` holds `rateFromAud` (set by the owner) and `roundTo` (e.g. 100 = round up to whole units). The conversion is `ceil(audCents × rate / roundTo) × roundTo`. It lives only in `PricingService`. Every order stores `currencyCode` and the `exchangeRate` used, plus `totalAud` for reporting.

### Shipping and tax

`ShippingZone` (a list of ISO country codes, `isFallback` for rest of world, `chargesGst`) has many `ShippingRate` rows (price in AUD cents and an optional `freeOverAmount`). Since prices are GST-inclusive, the GST shown is the included portion: `total × 10 / 110` for GST zones, and 0 elsewhere.

### Orders and payments

Order statuses:

```
PENDING_PAYMENT → PROCESSING → SHIPPED → DELIVERED
                  (also CANCELLED, REFUNDED)
```

Every status change writes an `OrderStatusChange` row. `Payment.provider` is one of `SQUARE`, `STRIPE` or `PAYPAL`.

Payment routing rule:

- `currencyCode === "AUD"` → Square card form
- any other currency → Stripe, charged in that currency
- PayPal is offered for every currency

## Backend architecture (`e-commerece-backend`)

### Existing setup

- `AppModule` wires `ConfigModule` (global, reads `.env`) and the global `PrismaModule`.
- `PrismaService` extends the generated `PrismaClient` with the `PrismaPg` adapter, using `DATABASE_URL` via `ConfigService.getOrThrow`.
- `PrismaModule` is `@Global()`.
- All routes are under the global `/api` prefix; `GET /api/health` runs `SELECT 1`.
- `main.ts` also registers cookie-parser, the global `ValidationPipe` and `AllExceptionsFilter` (`src/common/filters`). Env vars are validated at startup in `src/config/env.validation.ts`; add new required vars there and to `.env.example`.
- `AdminGuard` is a global guard: every controller whose path starts with `admin` is protected automatically. Mark the rare public admin handler (e.g. login) with `@Public()`.
- Seed with `npx prisma db seed` (`prisma/seed.ts`, run via tsx). Keep it re-runnable: upserts with `update: {}`.
- `configureApp()` (`src/app.setup.ts`) holds prefix/pipes/filter/cookies; `main.ts` and e2e tests both use it. E2E tests use `test/helpers/app.ts` (`createTestApp`, `loginAsAdmin`).
- Currency: `CurrencyService.resolve(code)` → `CurrencyContext` (`convert`, `toAudBounds`). All maths is integer (BigInt) in `pricing/currency-math.ts`; AUD is never rounded. Public price endpoints take `?currency=`.
- Slugs: `common/slug` `resolveSlug()` for every entity (auto `-2`, `-3`; explicit slug that is taken → 409). Slugs don't change when a name changes.
- Category tree: `CategoriesService.loadIndex()` loads the (small) table once for descendants, breadcrumbs and cycle checks. Never walk the tree with per-level queries.
- Product cards: `PRODUCT_CARD_SELECT` + `toProductCard()` (`catalog/products/product-card.ts`). "Available" variant = `isActive && stock > 0` (`AVAILABLE_VARIANT`), used by card sizes and size/colour filters.
- Collections: `buildCollectionWhere()` (`collections/collection-rules.ts`) is the only rules → `where` function; `buildFilterWhere(filters, exclude?)` builds storefront filters, and facet counts exclude their own group. Sorting, PRICE rules and price filters use `Product.price` (variant overrides apply only on the product page).
- Tags are stored lowercase. Deleting a category/attribute value also deletes smart rules that point at it. Products/variants with order history are archived/deactivated, never deleted.
- Listings: `ListingService` (`collections/listing.service.ts`) does cards, sorting, filters and facets for **both** collection pages and category pages (`GET /api/categories/:slug`). Don't build a second listing.
- Pages: `GET /api/pages/:slug` (home = `home`, which can't be deleted, renamed or unpublished). Product sections are resolved with one id-only query per distinct collection (max 12 product sections per page) plus one batched card query; never query per section. `validateSection()` holds the per-type rules.
- Rich text: every admin HTML field uses the `@SanitizeHtml()` DTO decorator (`common/html/sanitize-html.ts`, allow-list). Add it to any new HTML field. Links use `@IsSafeLink()`, image URLs `@IsImageUrl()` (`common/validation.ts`).
- Uploads: `POST /api/admin/uploads` (multipart field `files`). sharp checks the real type, auto-rotates, strips EXIF/GPS, fits 2400px, saves WebP. Storage is `StorageService` with `local` (served at `/uploads`) or `s3` (S3/R2) drivers, picked by `STORAGE_DRIVER`.
- Redirects: when a product, collection, category or page slug changes, call `RedirectsService.recordSlugChange(tx, …)` **inside the same transaction**. `planRedirect()` keeps the table free of chains and loops. The storefront calls `GET /api/redirects/resolve?path=` on a 404.
- Cache refresh: after every admin change, call `RevalidationService.notify([...tags])` (fire-and-forget, never awaited, never fails the request) with the tags in the table below.
- Customer auth (`auth/customer/`): cookie `customer_token`, signed with `CUSTOMER_JWT_SECRET` (must differ from the admin `JWT_SECRET`), scope `customer`. Admin uses `admin_token` + `JWT_SECRET`; neither cookie works on the other side. `CustomerGuard` is global: controllers under `account` require a customer automatically; other routes opt in with `@CustomerAuth('required' | 'optional')` and read `@CurrentCustomer()`. Every request re-checks `isActive` and `sessionVersion`, so deactivation and password changes sign people out at once. Admins work the same way: `AdminUser.sessionVersion` is in the token (`sv`) and admin sign-out bumps it, ending all of that admin's sessions. Both JWTs are HS256 only (`verifyOptions.algorithms`).
- Guest-checkout customers have no password. Registering with their email does **not** sign in: it emails a single-use "finish creating your account" link (same reset-token flow), so nobody can claim someone else's orders by typing their email. Reset tokens: random, stored as SHA-256 only, single use, 1 hour.
- CSRF: `CsrfGuard` (global) rejects POST/PUT/PATCH/DELETE without an `X-Requested-With` header. Webhooks called by other servers use `@SkipCsrf()`. E2E tests use `api(app)` from `test/helpers/app.ts`, which adds it.
- Rate limits (`@nestjs/throttler`, per IP, in memory): login 10/min (admin and customer), register 5/min, forgot-password 3/min, cart 120/min, apply discount code 10/min. Only routes with `ThrottlerGuard` are limited. Set `TRUST_PROXY` behind a load balancer. With several API instances, switch to a Redis store.
- Security: `helmet` is on for every API answer (cross-origin pictures allowed). The website sets its own headers in `next.config.ts` (no CSP yet, see docs/DEPLOY.md). `COOKIE_DOMAIN` makes `sessionCookieOptions()` (the single source of cookie options, also used to clear cookies) set cookies for the parent domain, which the website's server needs when the API is on a subdomain.
- Mail: inject `MAIL_SERVICE`. `MAIL_DRIVER=console` logs emails (with links) and keeps recent ones in memory for tests; `MAIL_DRIVER=smtp` sends through any SMTP server (nodemailer, `SMTP_*`); `MAIL_DRIVER=provider` sends real emails through Resend's HTTP API (`RESEND_API_KEY` required, `MAIL_FROM` must be on a domain verified in Resend). Shared layout/escaping in `mail/email-layout.ts`.
- Order emails (`orders/order-emails.ts` pure templates + `order-emails.service.ts`): confirmation is sent after `markPaid` returns `PAID` (never for `ALREADY_PAID`, so a repeated webhook sends nothing), shipping email after the admin marks `SHIPPED`. Fire-and-forget, never throws, built only from the order snapshot. The owner can switch each off (`StoreSettings.sendOrderEmails`, `sendShippingEmails`) and add a footer line (`emailFooterNote`).
- Reviews (`reviews/`): signed-in customers only, one per product (`@@unique([productId, customerId])`), `isVerified` when they have a paid order containing the product. New reviews are `PENDING` unless `StoreSettings.autoApproveReviews`. `Product.ratingCount/ratingTotal` are recomputed from APPROVED reviews on every change (`syncRating`, idempotent) and the `product:<slug>` tag is refreshed. Public: `GET/POST /api/products/:slug/reviews` (POST 10/min); the product detail has `rating: { count, average }`. Admin: `GET /api/admin/reviews[?status=&q=]`, `/counts`, `PATCH :id { status?, shopReply? }`, `DELETE :id`. Reviews are plain text (tags stripped), names shown as `Ayesha K.`.
- Feeds (`feeds/`): `GET /api/feeds/sitemap` (published products, collections, categories, pages; the website builds `sitemap.xml` from it) and `GET /api/feeds/meta.csv` (Facebook/Instagram catalogue, one row per variant, AUD, `id` = SKU, `item_group_id` = product slug; `buildMetaFeed` in `meta-feed.ts`). Give the owner `<API>/api/feeds/meta.csv` to paste into Meta Commerce Manager.
- Cart (`cart/`): httpOnly `cart_token` cookie, 30 days sliding. One cart per customer (`Cart.customerId` unique); the guest cart is merged on login/register (`planCartMerge`). Every read recalculates from the database. Lines are never dropped: each has `status` `OK | LIMITED | OUT_OF_STOCK | UNAVAILABLE` and `availableQuantity`; only `OK` lines count towards the subtotal, and any other line sets `canCheckout: false`. Max 10 per line, capped by stock (`capQuantity`). Every cart endpoint accepts `?currency=&country=&shippingRateId=` (without a rate, the zone's cheapest rate is used as an estimate, `shipping.isEstimate`). `POST/DELETE /api/cart/coupon`; an invalid code is rejected with its reason and never saved.
- **Pricing (`pricing/pricing.ts` → `calculatePricing`) is the ONLY place totals are calculated.** It's pure (inputs incl. `now` passed in); `PricingService.loadContext()` loads currency, GST settings, zone + rates and coupon (pass the transaction client inside a transaction). Rules:
  - Line unit price = `convertAudCents(unit AUD)` (same as listings); line total = unit × quantity; subtotal = sum of OK lines.
  - Coupons: PERCENTAGE of the subtotal, rounded **down** to the currency's `roundTo`; FIXED_AMOUNT stored in AUD and converted; FREE_SHIPPING zeroes shipping; discount ≤ subtotal; one per cart. `maxUsesPerCustomer` (optional) counts the shopper's non-cancelled orders with the code by account OR email (`PricingService.countShopperUses`): signed-in shoppers are checked in the cart, guests at checkout, and checkout counts again after locking the coupon row. Validity uses the AUD subtotal for `minOrderAmount`; invalid → `coupon.valid=false` + `reason` + `message`.
  - Shipping: rate price converted; free when AUD (subtotal − discount) ≥ `freeOverAmount`. Zone = the zone listing the country, else the fallback zone (`zoneForCountry`).
  - GST is the portion included in the price, GST zones only: `round((goods after discount + shipping) × rate / (100 + rate))`, rate from `StoreSettings.gstRatePercent`. Unknown country → `tax.status = CALCULATED_AT_CHECKOUT`.
  - `StoreSettings.removeGstForExports`: non-GST zones pay unit prices with GST removed (before conversion); shown as `gstRemovedForExport`.
  - Everything is also computed in AUD (`totalAud`, thresholds). Invariant: total = subtotal − discount + shipping, all on the currency's `roundTo` step.
- Checkout (`checkout/`): `POST /api/checkout/preview` returns the cart breakdown + `problems[]` (codes like `LINE_OUT_OF_STOCK`, `SHIPPING_RATE_REQUIRED`, `COUPON_INVALID`) + `shippingOptions` + `paymentMethods`, creating nothing. `POST /api/checkout` **requires an `Idempotency-Key` header** (8–100 chars; the frontend generates one per checkout attempt and reuses it on retry): 201 new order, 200 same order for a repeated key, 409 `{ problems }`. One transaction: cancel the bag's older unpaid order, re-validate + reprice, reserve stock for all lines with one conditional `UPDATE … WHERE stock >= qty` (`orders/stock.ts`), reserve the coupon use the same way, create the order with full snapshots + first status change. Order numbers come from the `order_number_seq` Postgres sequence (`MBS-10001`). Payment methods: AUD → `SQUARE`, `PAYPAL`; others → `STRIPE`, `PAYPAL`. The cart is emptied only when the order is paid.
- Orders (`orders/`): `OrderLifecycleService` owns status changes. `canTransition(from, to, actor)` (admin: PROCESSING → SHIPPED → DELIVERED, unpaid/processing → CANCELLED; payment: PENDING_PAYMENT/late-CANCELLED → PROCESSING, → REFUNDED). Every change writes `OrderStatusChange.changedBy`. `markPaid(orderId, payment)` is idempotent (by `providerPaymentId`) and returns `PAID | ALREADY_PAID | NEEDS_REFUND | AMOUNT_MISMATCH` — phase 6 webhooks call it and refund on `NEEDS_REFUND`. Cancelling returns stock and the coupon use. Stock changes refresh storefront caches only for products that sold out or came back.
- Payments (`payments/`): one `PaymentProviderAdapter` per provider (`providers/stripe|square|paypal.adapter.ts`, official SDKs: `stripe`, `square` v4x `SquareClient`, `@paypal/paypal-server-sdk`) with `createPayment`, `getStatus`, `verifyAndParseWebhook`, `refund` (+ PayPal `capture`). Status mapping lives in exported `map*Status` functions.
  - Routing is enforced on the server (`payment-rules.ts`): AUD → SQUARE or PAYPAL; other currencies → STRIPE or PAYPAL; only providers configured on this server (`PaymentConfigService.methodsFor`). Currencies must have 2 decimal places.
  - The amount always comes from the Order. Every attempt is a new `Payment` row with its own `idempotencyKey` sent to the provider. Failed/abandoned attempts leave the order PENDING_PAYMENT until its hold expires. Only the browser that placed the order (cart cookie) or the owning customer can pay it.
  - Flows: Stripe `POST /api/payments/stripe/intent` → `clientSecret`; Square `POST /api/payments/square { orderNumber, sourceId, verificationToken? }` (402 when declined); PayPal `POST /api/payments/paypal/order` → `paypalOrderId`, then `POST /api/payments/paypal/capture`; `POST /api/payments/:orderNumber/confirm` asks the provider for the real status. `GET /api/payments/config` returns public keys only.
  - Webhooks `POST /api/webhooks/{stripe,square,paypal}`: `@SkipCsrf()`, verified over the raw body (`NestFactory.create(..., { rawBody: true })`), recorded in `WebhookEvent` (unique per provider + event ID) so redeliveries are ignored; failures return 500 so the provider retries. Stripe = `Stripe-Signature`; Square = `x-square-hmacsha256-signature` over notification URL + body (`SQUARE_WEBHOOK_URL` must match exactly); PayPal = `POST /v1/notifications/verify-webhook-signature` (the SDK has no verifier).
  - Webhook, confirm, Square and PayPal capture all end in the same idempotent `OrderLifecycleService.markPaid` (it locks the order row). `NEEDS_REFUND` → automatic full refund of that payment + `Order.attentionNote`; `AMOUNT_MISMATCH` → never paid, `attentionNote` only. Admin list: `?needsAttention=true`; clear with `PATCH /api/admin/orders/:id { resolveAttention: true }`.
  - Refunds (`refunds.service.ts`): payment rows are locked and the amount is reserved as a PENDING `Refund` before calling the provider; pending + succeeded refunds count against what can still be refunded. Full refund of everything paid → order REFUNDED; partial → history note. `POST /api/admin/orders/:id/refund { amount?, reason }`, `POST /api/admin/orders/:id/cancel-and-refund { reason }`.
  - Never store or log card data or full provider payloads (`Payment.rawResponse` stays empty). Tests use `PAYMENTS_DRIVER=fake` (`FakeAdapter`, HMAC-signed fake webhooks), refused in production.
- Scheduler (`scheduler/`, `@nestjs/schedule`): releases unpaid orders after 30 min (every 5 min) and deletes expired carts (daily). Each job holds a Postgres advisory lock for its duration, so it never overlaps, even across servers. `SCHEDULER_ENABLED=false` in tests.
- `main.ts` enables CORS for `FRONTEND_URL` (comma-separated list) with `credentials: true`.
- ESM project (`"type": "module"`): imports use explicit `.js` extensions even in `.ts` files. Follow this for every new file.
- The test runner is Vitest (not Jest), and linting is oxlint (not ESLint).

### Planned modules

Each module lives in `src/modules/<name>/`:

| Module | Responsibility |
|---|---|
| `auth` | Admin login and customer login/register/password reset (JWT in httpOnly cookies, separate secrets). Separate guards: `AdminGuard`, `CustomerGuard`. |
| `account` | Customer profile, password change, addresses (one default, ISO country codes), wishlist |
| `customers` | Admin customer list/detail/deactivate |
| `catalog` | Categories, products, variants, images, size guides, attributes |
| `collections` | Collections, smart-rule → `where` builder, filter counts |
| `cart` | Server-side cart, cookie token, add/update/remove, apply coupon |
| `pricing` | `calculatePricing` + `PricingService` (currency, coupons, shipping, GST, totals); public `GET /api/currencies`; admin currencies and coupons |
| `checkout` | Preview, idempotent checkout, stock + coupon reservation, order creation (PENDING_PAYMENT) |
| `orders` | Order lifecycle (mark paid, cancel, expiry), customer history, guest lookup, admin list/detail/status/tracking |
| `payments` | Provider adapters (Square, Stripe, PayPal, fake), payment flows, webhooks, refunds, public payment config |
| `shipping` | `GET /api/shipping/options`; admin zones (one zone per country, one fallback) and rates |
| `scheduler` | Background jobs with advisory locks |
| `content` | Pages, sections, menus, banners, FAQ, store settings |
| `uploads` | Image upload (sharp → WebP) to local disk or S3/R2; returns `{ url, width, height }` |
| `redirects` | Old-slug redirects (automatic on slug change + admin CRUD), `resolve` for the storefront |
| `revalidation` | Tells the Next.js storefront which cache tags to refresh after admin changes |
| `mail` | `MailService` (console driver for development, Resend driver for real emails; order confirmation and shipping templates live in `orders/`) |
| `reviews` | Product reviews and the owner's approval screen |
| `feeds` | Sitemap data and the Meta product feed |
| `enquiries` | "Find your outfit" lead form (the shop-window QR code opens `/enquiry?source=window`): public `GET /api/enquiries/options`, `POST /api/enquiries` (5/min per IP, honeypot field `website`); admin `GET/PATCH/DELETE /api/admin/enquiries`, `GET /api/admin/enquiries/counts`. Table `Enquiry` (status NEW → CONTACTED → BOOKED → CLOSED, private `adminNote`). Budget and outfit-type choices live in `enquiry-options.ts` (codes in the DB, labels on screen). Admin screen: Enquiries. No QR image is generated; the owner makes one from the link. |

### Conventions

- **Routes:** public routes are under `/api/...`. Admin routes are under `/api/admin/...` and protected by `AdminGuard`. Keep public and admin controllers in separate files (`products.controller.ts`, `products.admin.controller.ts`).
- **Validation:** validate all input with DTOs. Add `class-validator` + `class-transformer` and a global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) when building the first DTO.
- **Cookies:** httpOnly, `sameSite=lax`, `secure` in production (`common/cookies.ts`).
- **Thin controllers:** controllers only parse input and call services. Business logic goes in services. Prisma is used only inside services.
- **Pagination:** list endpoints return `{ items, total, page, pageSize }`.
- **Errors:** throw Nest HTTP exceptions with clear messages the frontend can show to users.
- **Tests:** every service with business logic (pricing, collection rules, checkout, webhooks) gets a Vitest spec. Pricing must have tests for currency rounding, coupons, free shipping and GST.

## Frontend architecture (`e-commerece-frontend`)

Read `AGENTS.md` first: Next.js 16 has breaking changes. Check `node_modules/next/dist/docs/` before using any Next.js API you're unsure about.

### Structure

- `src/app/` holds routes only:
  - `(shop)` is the storefront, with shared `Header`/`Footer` in `(shop)/layout.tsx`
  - `(auth)` holds login/register/forgot-password
  - `account/` and `admin/` are top-level trees
  - the root `layout.tsx` sets up fonts (Geist, Playfair Display) and the HTML shell
- `src/modules/<domain>/` holds the `api/`, `components/`, `hooks/`, `types/` and `schemas/` folders, with a barrel `index.ts` per domain.
- `src/shared/` holds presentation-only components and layouts.
- `src/infrastructure/http/api-client.ts` is the **only** place `fetch` to the backend is configured (base URL, credentials, error handling). `modules/*/api` functions build on it.
  - Browser calls to cart/account/auth must use `credentials: 'include'` and send **`X-Requested-With: XMLHttpRequest` on every POST/PUT/PATCH/DELETE** (the API rejects them otherwise).
  - Server-side calls on behalf of a shopper (cart, account) must forward the `customer_token` and `cart_token` cookies and must not be cached.
- `src/config/brand.ts` holds brand constants. `src/config/env.ts` is for typed env access; use it instead of reading `process.env` directly.
- There is no global state library (Redux was removed: it was never used). Shopper and cart state live in `ShopperProvider` and `CartProvider` (React context); menus and drawers use local state. The cart is server data fetched from the API.
- Shared building blocks to reuse, not copy: `shared/components/FormError` (red message box), `shared/lib/validators` (`EMAIL_PATTERN`, `PHONE_PATTERN`), `shared/lib/date` (`formatDate`, `formatDateTime`), `modules/shop/components/ProductGrid` (every grid of product cards).
- Path alias `@/*` → `src/*`. Styling is Tailwind CSS v4.

### Storefront routes

| Route | Content |
|---|---|
| `/` | Homepage, rendered from the `home` Page sections |
| `/collections/[slug]` | Banner, intro, notice, filters, sort, paginated grid, SEO text with "Read more" |
| `/categories/[slug]` | Same layout as a collection page, for a category and its sub-categories (`GET /api/categories/:slug`) |
| `/products/[slug]` | Gallery with zoom, colour/size picker, size guide, price/sale price, stock, add to cart, wishlist, then customer reviews (server-rendered, tagged `product:<slug>`; the write-a-review form is the only client part) |
| `/pages/[slug]` | CMS pages built from sections |
| `/search?q=` | Search results (name and tags only; `GET /api/search`), `noindex` |
| `/login`, `/register`, `/forgot-password` | Customer sign-in pages (`?next=` returns the shopper to the page they came from; `safeNext()` only allows addresses inside this site) |
| `/account/reset-password`, `/account/set-password` | Pages the emailed links open (public) |
| `/account/orders`, `/account/orders/[orderNumber]`, `/account/addresses`, `/account/profile` | Signed-in area (`app/account/(area)/layout.tsx` calls `requireCustomer`) |
| `/wishlist` | Saved products (signed-in) |
| `/cart` | The bag page (items, quantity buttons, discount code, summary). Header bag icon opens a slide-in panel (`CartDrawer`, lazy-loaded). |
| `/checkout`, `/checkout/success?order=` | Contact, delivery address (saved or new), shipping, then payment; then the "thank you" page. |

`/sitemap.xml` and `/robots.txt` are built by `app/sitemap.ts` and `app/robots.ts` (sitemap data from `GET /api/feeds/sitemap`; robots blocks admin, account, cart, checkout, login, search).

**Bag and checkout (Phase 5).** The bag lives on the server; the browser never sends or decides a price. `CartProvider` (`modules/cart`) fetches it in the browser (a `cart_hint` cookie means anonymous visitors with an empty bag make no request) and every action (`add`, `setQuantity`, `remove`, coupon) is a `useCallback` so effects that use it don't loop. Checkout (`modules/checkout`): the summary is priced by `GET /api/cart?country=&shippingRateId=`; shipping choices come from `GET /api/shipping/options`; "Continue to payment" calls `POST /api/checkout` with an `Idempotency-Key` (new key only when the customer changes their details), which creates the unpaid order and holds the stock; `PaymentSection` then shows the methods the server allows (AUD → Square or PayPal, other currencies → Stripe or PayPal). Provider scripts (Stripe.js, Square Web Payments SDK, PayPal JS) are loaded only when the payment step opens (`loadScript`); card details never reach our server. After paying, the server asks the provider for the real status (`POST /api/payments/:order/confirm`); the browser's word is never trusted. `AddressFields` and `OrderDetailBody` are shared with the account pages.

**Testing payments locally.** Without provider keys the server offers no payment methods (the order is created and held; the page says to contact us). To test the whole flow, run a second backend with `PAYMENTS_DRIVER=fake` (for example `PORT=3010 PAYMENTS_DRIVER=fake FRONTEND_URL=http://localhost:3002 node dist/main.js`) and a frontend started with `NEXT_PUBLIC_API_URL=http://localhost:3010/api` on port 3002. In fake mode Square charges a pretend card; Stripe and PayPal need real sandbox keys to be tried. Remove the test orders afterwards: paid or held orders keep their stock, so restore stock and `salesCount` when deleting them.

**Public shop pages must not read cookies or headers** (no `cookies()`, `headers()`; `searchParams` only where truly needed, e.g. filters). That is what lets them be built once and served from cache (`x-nextjs-cache: HIT`, about 9 ms instead of about 270 ms). Two things that used to need cookies are handled differently:

- **Currency:** it is part of the page's internal address. `src/proxy.ts` reads the `currency` cookie and rewrites `/products/x` to `/AUD/products/x` (or `/USD/...`), so every shop page lives under `app/(shop)/[currency]/` and takes `params.currency` (validate it with `resolveCurrency()`, never trust it). The browser address does not change; visitors cannot open `/AUD/...` directly (404, no duplicate pages for Google). `[currency]/layout.tsx` builds each offered currency ahead of time (`generateStaticParams`); product and CMS pages use `generateStaticParams() { return []; }` so each is built on first visit and then kept ready. Collection and category pages use `searchParams`, so they are rendered per request (their data is still cached).
- **Signed-in customer and saved products:** asked in the BROWSER after the page appears (`ShopperProvider`, `useShopper()`), not by the server. A small non-secret cookie `shopper_hint` (see `modules/account/hint.ts`) tells the browser whether to ask at all, so anonymous visitors make no request. Set it on sign-in/register, clear it on sign-out.

Personal pages (`app/account/**`, `/login`, `/register`, `/wishlist`, `/search`, `/enquiry`) are rendered fresh and MAY read cookies through `modules/account/server.ts` (`getCustomer`, `requireCustomer`, `accountGet`, which forward `customer_token` and are never cached) and `getSelectedCurrency()`. `ShopShell` (header, footer, `ShopperProvider`) takes `currency` as a prop and is shared by both.

Adding a new shop page: put it under `app/(shop)/[currency]/`, take the currency from params, and do not read cookies. If it needs the cart (Phase 5), fetch it in the browser like the shopper above.

### Rules

- **Server components by default.** Collection, product and CMS pages must be server-rendered for SEO. Use client components only for interactivity (pickers, carousels, filters, cart drawer).
- **Use `next/link`** for internal links, never `<a href="#">`. **Use `next/image`** for every product and banner image, with correct `sizes`.
- **Use `generateMetadata`** on every page: title, description, canonical URL, Open Graph image.
- **Add JSON-LD:**
  - `Product` (with offers, price, currency and availability) on product pages
  - `BreadcrumbList` on product and collection pages
  - `FAQPage` on the FAQ page
  - `Organization` in the root layout
- **Prices on screen** always come from the API's `{ amount, currencyCode }` passed through `formatMoney`.
- **Mobile-first.** Most customers come from Instagram/Facebook on phones. Test every page at 375px width.
- **Use real data shapes for mock data.** While the backend isn't ready, keep mock data in `src/modules/<domain>/mock/` with the same TypeScript types the API will return, so switching to the real API changes only the data source.

### Admin panel (`/admin`)

Built so far: Orders, Shipping, Currencies, Coupons, Reviews (approve/hide/reply/delete; Settings has the email switches and "show new reviews straight away"), plus the Settings switch "Orders sent overseas are GST-free" (`StoreSettings.removeGstForExports`, admin-only field). Customers (list with orders and total paid, detail window with addresses and latest orders, switch off/on; guests are shown as "Guest") and the Dashboard (sales today / this week / this month, to-do counts, latest orders, running-low stock, best sellers) are built too, so every screen in the list below exists. Dashboard backend: `GET /api/admin/dashboard` (`dashboard/`); "today", "week" (Monday start) and "month" use Australia/Sydney time (`period-bounds.ts`); a sale is a paid order (`PROCESSING/SHIPPED/DELIVERED`) counted from `placedAt`, in AUD, so refunded and cancelled orders drop out. "Running low" = active variant with 2 or fewer left (`LOW_STOCK_LIMIT`). Coupon DTO note: never give a DTO field a default value if an `UpdateDto` is made with `PartialType`, because the default leaks into every PATCH.

- Has its own layout and login, protected by the admin session. Never linked from the storefront.
- **Built for a non-technical owner:**
  - large clear forms
  - drag-and-drop image upload with reordering
  - a variant generator (pick sizes and colours, and the variant rows are created automatically)
  - one-click order status buttons
  - plain-language labels ("Price shown to customers", not `compareAtPrice`)
- **Screens:**
  - Dashboard (sales today/week/month, recent orders)
  - Products
  - Categories
  - Collections (manual picker + smart rule builder)
  - Filters/Attributes
  - Orders (built: list with tabs and search, detail with ship/deliver/refund/cancel, private note)
  - Customers
  - Coupons (built)
  - Shipping (built: zones + rates)
  - Currencies (built)
  - Pages
  - Menus
  - Banners
  - FAQ
  - Settings

## SEO and marketing requirements

These are promised to the client, so they're not optional:

- Clean URLs, `sitemap.xml`, `robots.txt`, canonical tags, and editable SEO fields on products, collections and pages.
- AI-search friendly: structured data (above), a real FAQ page, and descriptive headings.
- Meta Pixel and Google Analytics 4. IDs come from `StoreSettings` and are loaded once in the root layout (`modules/tracking`: `TrackingScripts` puts a tiny queue in first and loads the big Meta/Google files when the browser is idle; `lib/track.ts` sends `ViewContent`, `AddToCart`, `InitiateCheckout` and `Purchase` to both, using the variant SKU as the item ID so it matches the Meta feed; `Purchase` is sent once per order). Not added: a cookie-consent banner (not required in Australia; add one if the shop starts targeting the EU/UK).
- A Meta product feed endpoint for Facebook/Instagram Shopping.
- A WhatsApp chat button (number from `StoreSettings`) and social links.
- Automatic emails: order confirmation and shipping update.

## Storefront cache tags

The backend POSTs `{ "tags": [...] }` to `FRONTEND_REVALIDATE_URL` with header `x-revalidate-secret: <REVALIDATE_SECRET>` after admin changes. The frontend must tag its `fetch` calls with the **same** names and call `revalidateTag()` for each tag it receives. Tag builders: `CacheTags` in `src/modules/revalidation/revalidation.service.ts`.

| Tag | Sent when | Frontend fetches that should use it |
|---|---|---|
| `product:<slug>` | product, its variants (stock/price/sizes) change; old **and** new slug on rename | product page |
| `products` | any product/variant change, attributes/filters, size guides | collection pages, category pages, search, pages with product sections, product pages |
| `collection:<slug>` | collection edited, products added/removed/reordered; old + new slug on rename | collection page, pages with a section/tile using it |
| `collections` | any collection change | anything listing collections (tiles, menus) |
| `category:<slug>` | category edited; old + new slug on rename | category page |
| `categories` | any category change or reorder | category tree, menus, breadcrumbs on product/category pages |
| `page:<slug>` | page or its sections change; old + new slug on rename | that CMS page (`page:home` = homepage) |
| `pages` | any page created/renamed/deleted | footer page links |
| `menu:<handle>` | menu items change | header (`menu:main`), footer (`menu:footer`) |
| `banners` | any banner change | banner placements |
| `faqs` | any FAQ change | FAQ page and pages with an FAQ section |
| `settings` | store settings change | root layout (announcement bar, WhatsApp, social links, Pixel/GA) |
| `redirects` | a redirect is created/changed/deleted (including on slug changes) | cached redirect lookups |
| `currencies` | an exchange rate or currency changes (sent with `products`) | currency switcher list |

## Cross-cutting notes

- Uploaded image URLs come from `UPLOADS_PUBLIC_URL` (local) or `S3_PUBLIC_URL` (S3/R2). Add that host to `images.remotePatterns` in `next.config.ts` for `next/image`.

- Backend CORS and the frontend dev port are coupled: the backend defaults to allowing `http://localhost:3001`. Keep `FRONTEND_URL` and the frontend port in sync.
- There is no shared types package yet. Until one exists, keep frontend API types in `src/modules/<domain>/types/` matching the backend DTOs exactly, and update both sides in the same change.
- `AGENTS.md` in the frontend is rewritten by `next dev`. If it shows as changed after running dev, commit it as-is.

## Milestones

| Week | Goal |
|---|---|
| 2 | Storefront design with mock data: home, collection page, product page, cart. **Client design approval.** |
| 3–4 | Auth, catalog, collections, content, cart modules + admin screens for products, categories, collections, pages, menus |
| 5 | Pricing, checkout, orders + admin order management |
| 6 | Square, Stripe, PayPal; emails; feeds; Pixel/GA; SEO checks |
| 7 | Testing, product upload, launch |

When starting a task, check which milestone it belongs to and don't build features from later milestones unless asked.