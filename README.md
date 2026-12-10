# Fena: Orders module

The Orders module of an e-commerce shop for customers in the United Kingdom and Ireland: browsing products, placing an order with an optional coupon, a simulated payment that expires after 10 minutes, confirmation emails that survive temporary failures, and full refunds.

> **Status:** design complete, implementation in progress. Sections marked *(planned)* describe what is being built and will be updated with the real commands and results.

## Contents

1. [Running locally](#running-locally)
2. [Architecture](#architecture)
3. [Technical decisions](#technical-decisions)
4. [Business assumptions](#business-assumptions)
5. [Known limitations](#known-limitations)
6. [Automated tests](#automated-tests) *(planned)*
7. [Production readiness](#production-readiness)
8. [AI-assisted development](#ai-assisted-development)

## Running locally

Requirements: Docker and [mise](https://mise.jdx.dev). On Apple Silicon, enable Rosetta for x86_64/amd64 emulation in Docker Desktop: every image is `linux/amd64`, as on typical production hosts.

```bash
mise install --monorepo   # Node.js and the repository tools, at the pinned versions
mise run dev              # builds and starts the whole stack; code changes reload
```

| Service | Purpose | Local address |
| --- | --- | --- |
| `frontend` | Next.js shop | http://localhost:3000 |
| `api` | NestJS REST API; OpenAPI docs at `/docs`, liveness at `/health`, readiness (database reachable) at `/ready` | http://localhost:8080 |
| `worker` | Payment expiry, emails, refunds | (no port) |
| `postgres` | PostgreSQL 17 | localhost:5432 |
| `mailpit` | Catches every email sent by the app | http://localhost:8025 |

The API and the worker apply pending database migrations when they start. Code changes are synced into the containers and reload; a change to `package.json` rebuilds the image.

The API inserts the initial customers, coupons and products when it starts (`mise run seed` does the same against the local database). Rows that already exist are left alone, so restarts keep the stock and counters that orders changed. The data was written for this project, because the brief ships no data files; it follows the brief's structures (`src/api/src/database/seed/data/`) and covers the edge cases on purpose:

| Customer (email) | Delivery, currency | Coupons |
| --- | --- | --- |
| `alice@example.com` | GB, GBP | `WELCOME10` (10%), `FURNITURE20` (20% on furniture), `SPRING15` (expired), `FREEORDER` (100%) |
| `sean@example.com` | IE, EUR | `ELECTRONICS15` (15% on electronics), `SUMMER5` (expired) |
| `olivia@example.com` | GB, EUR: UK VAT on euro prices | `WELCOME10` |
| `niamh@example.com` | IE, EUR | none |

Products include one with a single unit left (27-inch monitor), out-of-stock ones with and without backorder (Walnut bookshelf, Standing desk), one priced only in GBP and one only in EUR, and two without a category.

Every command is a mise task, run from the repository root (`mise tasks` lists them):

```bash
mise run install     # dependencies, for editors and local checks
mise run check       # everything CI checks: lint, types, unit and end-to-end tests, build
mise run test        # API unit tests
mise run test:e2e    # API end-to-end tests; without DATABASE_URL they start a throwaway PostgreSQL container
mise run migration:generate AddRefundReason   # an API migration from the entities, against the local database
mise run seed        # insert the missing initial data into the local database
mise run db          # psql on the local database, e.g. \dt or \d "order"; mise run db -- -c '<SQL>' runs one query
```

GitHub Actions runs `mise run install` and `mise run check` for every component on each push (`.github/workflows/checks.yml`).

## Architecture

### Production architecture

```mermaid
flowchart LR
    customer([Customer browser])
    subgraph edge [Public edge]
        lb[Load balancer / HTTPS]
    end
    subgraph app [Application]
        frontend[Frontend<br/>Next.js, N instances]
        api[Orders API<br/>NestJS, N instances, stateless]
        worker[Worker<br/>NestJS, M instances]
    end
    subgraph data [Data]
        db[(PostgreSQL<br/>managed, with backups)]
    end
    subgraph external [External providers]
        payments[Payment provider]
        email[Email provider]
    end
    observability[Logs, metrics, alerts]

    customer --> lb --> frontend
    lb --> api
    frontend --> api
    api -- "transactions:<br/>orders, stock, coupons,<br/>email notifications" --> db
    worker -- "SELECT ... FOR UPDATE SKIP LOCKED<br/>expire, send, refund" --> db
    worker --> email
    worker -- refunds --> payments
    api -- payments --> payments
    api & worker -.->|"on start: migrations<br/>under an advisory lock"| db
    api & worker -.-> observability
```

| Component | Responsibility |
| --- | --- |
| **Frontend** | Product catalogue, cart, order review, payment simulation, order list and details. It holds no business rules: prices and totals always come from the API. |
| **Orders API** | Validates requests, prices orders, reserves stock and coupons, records payments and refund requests. Every state change is one transaction. It keeps no state in memory, so any number of instances can run behind the load balancer. |
| **Worker** | Work that must not depend on a customer's request or browser: expiring unpaid orders after 10 minutes, sending and retrying emails, processing refunds. Same codebase as the API, separate process, scaled on its own. |
| **PostgreSQL** | The single source of truth, including the work queue: due emails, pending refunds and unpaid orders are rows that workers claim with `FOR UPDATE SKIP LOCKED`. |
| **Payment and email providers** | External services behind interfaces (`PaymentGateway`, `RefundGateway`, `EmailSender`), simulated locally. |

### Main flows

- **Placing an order:** one transaction finds the customer by email, prices the order, reserves stock with a conditional `UPDATE` and holds the coupon. A repeated request with the same `Idempotency-Key` returns the existing order.
- **Paying:** the provider is never called inside a database transaction. A short transaction first records the attempt as `processing`; a partial unique index allows one processing or successful attempt per order, so a double click or a second tab gets 409 instead of a second charge. Then the provider charges the card, with the attempt's id as its idempotency key. A second transaction confirms the order with a conditional `UPDATE ... WHERE payment_status = 'pending' AND expires_at > now()` and, in the same transaction, marks the attempt successful, redeems the coupon, counts the order for the customer and writes the `email_notification` row. If the order expired while the provider was charging, that `UPDATE` changes no row: the charge is cancelled and the attempt recorded as failed. A declined card is recorded as a failed attempt and the customer may try again. The response does not wait for the email.
- **Expiring:** the worker periodically expires pending orders whose `expires_at` has passed, gives back stock and coupon, and queues the "payment expired" email. A payment and an expiry racing for the same order cannot both succeed: whichever `UPDATE` comes first wins, the other changes no row.
- **Emails:** the worker claims due rows, sends them, and on failure retries with exponential backoff. After the last attempt the notification is marked `failed`, visible on the order and can be resent. A notification is never lost, because it is written in the same transaction as the event that caused it.
- **Refunds:** a request moves the order to `refund_pending`; the worker calls the refund gateway, retries temporary failures and finishes with `refunded` (and an email) or `refund_failed`.

### Implemented, simulated, needed for production

| | Locally | In production |
| --- | --- | --- |
| API, worker, frontend, database, migrations | Implemented (Docker Compose) | Same code; managed hosting, e.g. Cloud Run services and Cloud SQL |
| Payment and refund provider | Simulated: the customer picks success or failure; refunds fail now and then to exercise retries | A real provider (e.g. Stripe) behind the same interfaces, with webhooks for asynchronous results |
| Email delivery | Simulated with Mailpit, which catches the emails | A transactional email provider (e.g. SES, SendGrid) |
| Work queue | PostgreSQL rows claimed with `SKIP LOCKED` | The same at moderate volume; a dedicated queue (SQS, Cloud Tasks) when volume requires it, with the table kept as the outbox |
| Secrets, monitoring, alerting, backups | Not included | Needed, see [Production readiness](#production-readiness) |

## Technical decisions

- **NestJS on Node.js and TypeScript.** Modules with explicit boundaries (products, customers, orders with their pricing, payments, refunds, notifications) and dependency injection, so the simulated providers are swapped in tests and later for real ones.
- **PostgreSQL** for transactions, conditional updates, row locks with `SKIP LOCKED`, partial indexes and `timestamptz`. SQLite cannot handle concurrent writers from several instances.
- **TypeORM 1.x** for its first-party Nest integration and migrations generated from entities. Its pitfalls were checked against PostgreSQL before use: no lock around migrations, `update()` ignoring soft delete, `bigint`/`numeric` returned as strings. They are handled explicitly.
- **No Redis or message broker.** Every background job (expiry, emails, refunds) needs a durable record in the database anyway. A separate queue would duplicate that state and add a component that can fail independently. Polling a few indexed queries every few seconds is cheap at this scale, and the table can later feed a real queue without changing the business code.
- **Conditional updates instead of read-then-write** for every state transition and stock change. Concurrency between customers, instances and workers is handled by the database, without application locks.
- **Migrations on startup, under an advisory lock.** The API and the worker run pending migrations before they start serving. TypeORM takes no lock itself: two instances migrating at the same time race, which was reproduced. With a PostgreSQL advisory lock around the run, the first instance applies the migrations and the others wait, then find nothing to do (checked with four concurrent processes). This keeps the stack to one process type per role, as the project template expects; a separate migration step is a production improvement (see [Production readiness](#production-readiness)).
- **The database guards the invariants**, not only the code: CHECK constraints tie the order status to the payment status and keep the totals consistent (`total = net − discount + VAT`), a partial unique index allows one successful payment per order, each order has at most one refund and one email of each type. A bug in a service then fails loudly instead of leaving inconsistent data.
- **Money as integers in minor units** (pence, cents); prices, VAT rate and discount are copied into the order when it is placed.
- **One settings file** (`src/settings.ts`) for business constants: VAT rates, payment timeout, refund window, retry policy, quantity limit. Environment configuration (database URL, ports) is separate.
- **Zod** for request validation and **OpenAPI** (`@nestjs/swagger`) generated from the same schemas.
- **Next.js** for the frontend, from the project template the repository is based on.
- **Vitest and Supertest**, end-to-end tests against a real PostgreSQL database created per test file.

## Business assumptions

The brief leaves several rules open on purpose. These are the assumptions made, with the reasons.

**Customers**

1. The customer is found by email, ignoring case and surrounding spaces. An invalid email is rejected (400); a valid email with no customer is rejected (422), as the brief requires.
2. Delivery country and currency come from the customer's profile; they are independent (a GB customer paying in EUR pays UK VAT on EUR prices).
3. `completedOrdersCount` grows when an order is paid, `abandonedOrdersCount` when its payment expires. A refund changes neither. The counters do not restrict ordering, because the brief gives no rule for that.

**Products, prices and VAT**

4. A product without a price in the customer's currency cannot be ordered by that customer; it is shown as unavailable in that currency. There is no currency conversion.
5. Prices are net. VAT is the standard rate of the delivery country: GB 20%, IE 23%.
6. The order keeps a copy of everything it was priced with: product names, categories, unit prices, VAT rate, discount, and the customer's country, currency and email. Later changes to products or customers do not change placed orders.
7. Quantity per line is a whole number from 1 to 100 (a setting). The limit is input validation of this module, not a product rule: it stops typing mistakes and abuse. An order whose amounts would exceed the integer columns of the database is refused with 422. The same product listed twice is merged into one line.
8. Totals: line net amounts; the discount per eligible line, rounded half-up to the minor unit; VAT once on the discounted net total, rounded half-up; amount payable = net − discount + VAT.

**Coupons**

9. A coupon must be one of the customer's coupons and not expired; codes are matched ignoring case.
10. One coupon per order ("apply an eligible discount coupon").
11. The discount applies to net prices, before VAT.
12. A category coupon discounts only products of that category; a coupon without a category discounts the whole order. A category coupon with no matching product in the order is rejected with a clear message rather than applied as a zero discount.
13. Coupons are single-use. A coupon is held while its order awaits payment, consumed when the order is paid, released when the payment expires, and not given back after a refund. *Question for the product manager:* the data has no "used" flag; if coupons are meant to be reusable until they expire, the hold logic is removed and nothing else changes.
14. A coupon that expires during the 10-minute payment window is still honoured: the customer was shown that price.

**Stock**

15. Stock is reserved when the order is placed and given back when its payment expires or the order is refunded.
16. If `allowSellingWhenOutOfStock` is false, an order that exceeds the stock is rejected as a whole, naming the products that are short; there are no partial orders.
17. If it is true, stock may go below zero: a negative value is the number of units sold ahead of stock (backorder).

**Orders and payments**

18. Order status: `awaiting_payment → confirmed | cancelled`, then `confirmed → refunded`. Payment status: `pending → paid | expired`, then `paid → refund_pending → refunded | refund_failed`.
19. A failed payment does not end the order: the customer may try again until the 10 minutes run out. Every attempt is recorded.
20. The 10 minutes count from the order's creation. A payment attempt after that is rejected even if the worker has not yet marked the order expired.
21. An expired order cannot be paid or reopened; the customer places a new one. Orders cannot be edited after they are placed.
22. A customer may have several unpaid orders at the same time.
23. There is no manual cancellation: an unpaid order simply expires.
24. Orders are never deleted, only their statuses change.
25. Every order has a human-readable number (e.g. `FEN-000123`) next to its internal id, for emails and customer support.
26. An order fully covered by a coupon (total 0) is still a sale with a cost to the business. The customer confirms it like a payment (within the same 10 minutes), and it gets a successful payment record of 0 with the method `fully_discounted`, so every confirmed order has exactly one successful payment (a unique index guarantees it). The payment provider is not called. The tax treatment of such orders (e.g. VAT on the cost of goods given away) is for the finance team to confirm; the order holds the full net amount and discount they need.

**Emails**

27. Emails are sent for a confirmed order, an expired payment and a completed refund, to the email stored on the order.
28. Each email is attempted up to 5 times with growing delays, then marked `failed` and can be resent. Delivery is at least once: in a rare crash between sending and recording, the customer may receive an email twice, which is preferred to losing it.

**Refunds**

29. A full refund can be requested once, for a confirmed order, within 14 days. By law (UK Consumer Contracts Regulations 2013; Ireland's Consumer Rights Act 2022) the 14 days run from the day the goods are received. This project has no shipping module, so the window counts from payment. This is a simplification: in production it would count from delivery.
30. Refunds are processed asynchronously, as with a real provider. A refund of a zero-total order records a refund of 0 and gives back the stock without calling the provider.

**Access and formats**

31. The order list shows the orders of the email entered. There is no authentication (out of scope), so anyone who knows an email can see its orders, and its profile and coupons (`POST /customers/lookup`); order ids are random UUIDs. There is no endpoint that lists customers, and the email is sent in the request body, not the URL, so it stays out of access logs.
32. Orders are accepted only for GB and IE.
33. Times are stored in UTC and shown in the browser's time zone; amounts are formatted per currency. Emails and the interface are in English.

## Known limitations

- No authentication or authorisation; see assumption 31.
- The refund window counts from payment, not from delivery (assumption 29).
- VAT rates are constants in the code. In production they change over time and would be stored with the dates they apply from; the copy kept on each order protects past orders already.
- The worker polls the database every few seconds, so an order expires up to a few seconds after its 10 minutes. The API treats it as expired from the exact moment.
- No invoices or accounting export; the data needed for them is stored on each order.
- Order lists are not paginated beyond a fixed limit.
- If the payment provider does not answer, the attempt stays `processing` and the order cannot be paid again until it is resolved. In production a worker job would ask the provider for the result of such attempts (by their idempotency key) and finish them; here they are left for manual handling.

## Automated tests

*(planned)* The scenarios chosen, by risk:

- **Pricing (unit tests):** VAT for GB and IE, category and general coupons, rounding, a coupon with no matching product, a 100% coupon, a product without a price in the customer's currency.
- **Ordering (end-to-end, real PostgreSQL):** unknown email, invalid email, stock limits with and without backorder, the same `Idempotency-Key` sent twice, a coupon held by one pending order and refused for a second one.
- **Concurrency:** two customers buying the last unit; a payment and an expiry racing for the same order; two workers claiming the same emails.
- **Background work:** expiry after 10 minutes with a controlled clock, giving back stock and coupon; an email provider failing and the email being retried and sent; a refund provider failing temporarily.
- **Refunds:** inside and outside the 14-day window, a second refund request, a zero-total order.

## Production readiness

Beyond what is implemented, a production deployment needs:

- **Hosting and deployment:** infrastructure as code and a deploy pipeline (out of scope here: the repository has CI checks only). The API, worker and frontend run as separate services with health checks; the API and frontend autoscale. The worker shares the API's image, is started with `dist/worker.js` and needs at least one instance with CPU always allocated, because it polls rather than serves requests (on a serverless platform such as Cloud Run: minimum instances 1, CPU always on).
- **Migrations as a deploy step:** once schema changes grow, run migrations as a separate job in the deploy pipeline instead of on startup. A failed migration then stops the deploy before the new version takes traffic (instead of every instance restarting in a loop), a long migration cannot exceed the instances' startup timeout, and the application's database user can lose the right to change the schema. Migrations must stay backward compatible either way, as old instances keep running during a rolling deploy.
- **Database:** managed PostgreSQL with automated backups, point-in-time recovery and a tested restore; connection pooling sized for API and worker instances.
- **Secrets** in a secret manager, separate per environment.
- **Real providers:** payments and refunds with webhooks verified by signature; a transactional email provider with bounce handling.
- **Observability:** structured logs with request ids, metrics (orders, payment failures, emails waiting and failed, refunds failed), alerts on failed emails and refunds and on worker lag.
- **Security:** authentication for customers and staff, rate limiting on order creation and payment endpoints, CORS limited to the frontend's domain.
- **Operations:** a staff view to resend failed emails and retry failed refunds; data retention rules for personal data (GDPR).
- **Scale:** a dedicated queue once polling the database becomes the bottleneck; read replicas for order lists.

## AI-assisted development

AI (Claude Code) was used throughout: to analyse the brief, explore and test technical options, implement, and review. Decisions stayed with me: the AI proposed, I questioned and decided. Representative exchanges:

- **Cutting complexity.** The first architecture the AI proposed used Redis with BullMQ, an outbox table with a relay, and a delayed job plus a periodic sweeper for expiry. I asked *"why BullMQ?"*. The answer was that it duplicated what PostgreSQL already did, and the design was simplified to the database-backed worker described above. A follow-up request, *"list the whole stack with what each tool is for, I think a lot of it is unnecessary"*, removed six more components.
- **Choosing the ORM.** I asked the AI to explain why it called TypeORM "heavy" and decided on TypeORM for its NestJS integration. Instead of relying on its own knowledge of TypeORM 1.x, the AI built a test project against PostgreSQL in Docker and checked each rule. This exposed that TypeORM does not lock migrations (two instances started together fail) and corrected one of its own earlier claims about soft delete.
- **Catching a false positive.** While reviewing its own test, the AI found that the test passed while writing to the main database instead of its test database, because the connection settings were read when the module was imported. It fixed the setup and documented the pitfall.
- **Filling the gaps in the brief.** The AI listed every open business rule with a proposed assumption; I accepted, changed or questioned each one. Examples: I asked for emails on expiry and refunds and for asynchronous refunds ("we treat this as production"); I questioned the zero-total order proposal ("a free order is still a cost, the documents must match"), which led to the payment record of 0 in assumption 26; I asked for the legal refund window, which the AI checked for the UK and Ireland.
- **Guardrails for the AI itself.** The project's agent skills (coding rules the AI follows) were chosen and extended for this stack: official NestJS skills, a soft-delete-by-default rule, and a TypeORM-on-PostgreSQL skill written from the tests above.
