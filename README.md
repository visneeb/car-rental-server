# Car Rental API

REST API for a multi-country car rental service. Customers browse cars, get a price and book. Staff approve bookings and run the branches. A super admin decides which staff role may do what.

Web client: [car-rental-client](https://github.com/visneeb/car-rental-client).

**Stack:** Node.js · TypeScript · Express 5 · PostgreSQL 17 · Prisma ORM 8 · Zod

## Quick start

Requirements: Node.js 22.18+, 24.11+ or 26+, and Docker.

```bash
git clone https://github.com/visneeb/car-rental-server.git
cd car-rental-server
cp .env.example .env          # then set JWT_ACCESS_SECRET to a random 32+ character string
docker compose up -d --wait   # PostgreSQL on localhost:5433
npm install
npm run db:setup              # empty database: creates the schema, then seeds it
npm run dev                   # http://localhost:4000, health check at /health
```

`npm run db:seed` alone reloads the sample data and **wipes every table first**. After a schema change, `npm run db:update` keeps your data. To start over instead (this deletes all local data):

```bash
docker compose down -v && docker compose up -d --wait && npm run db:setup
```

`npm run typecheck` checks types.

### Seed accounts (development only)

| Role                    | Email                                                                              | Password         |
| ----------------------- | ---------------------------------------------------------------------------------- | ---------------- |
| Super admin             | `superadmin@carrental.local`                                                       | `SuperAdmin@123` |
| Admin (all permissions) | `admin@carrental.local`                                                            | `Admin@12345`    |
| Customer                | `somchai@example.com`, `yuki@example.com`, `emily@example.com`, `liam@example.com` | `Customer@123`   |
| Customer (suspended)    | `mark@example.com`                                                                 | `Customer@123`   |

Seeded pending bookings are cancelled after 48 hours; run `npm run db:seed` to restore them.

The seed refuses to run when `NODE_ENV=production`, or when `DATABASE_URL` points anywhere but this machine. `NODE_ENV` is required; the server won't start without it.

## Project structure

```
prisma/
  models/*.prisma        data model, one file per area
  seeds.ts               development data
  constraints.ts         booking constraints
  apply-constraints.ts   adds them without wiping data
src/
  server.ts              starts the app and expires old pending bookings
  app.ts                 Express setup: security headers, CORS, body limit, error handler
  routes.ts              public vs private (login required) route groups
  config/                validated env vars, database client
  middlewares/           authenticate, authorize, validate, error handler
  modules/<feature>/     one folder per feature:
    *.routes.ts            paths, permission and validation per route
    *.controller.ts        HTTP in/out only
    *.service.ts           business rules and queries
    *.validation.ts        Zod schemas for params, query and body
  types/                 type declarations
  utils/                 errors, passwords, time zones, shared schemas
```

Modules: `auth`, `users`, `locations`, `cars`, `add-ons`, `bookings` (customer, guest, admin and reports), `pricing`, `exchange-rates`, `roles`, `audit`.

## API

Base URL: `/api/v1`.

### Conventions

- **Responses:** success returns `{ "data": ... }`. A list also returns `"meta": { page, pageSize, total, totalPages }`.
- **Errors:** `{ "error": { "code", "message", "details"? } }`, with a stable `code` such as `VALIDATION_ERROR`, `CAR_ALREADY_BOOKED` or `INVALID_STATUS_TRANSITION`.
  - 400: invalid input
  - 401: not logged in
  - 403: missing permission or disabled account
  - 404: not found, including other users' bookings
  - 409: conflicts with current state
  - 429: too many requests
- **Auth:** send `Authorization: Bearer <accessToken>`. The access token lasts 15 minutes. `POST /auth/refresh` issues a new one from the refresh cookie.
- **Dates:** send ISO 8601 with an offset, e.g. `2027-01-10T10:00:00+07:00`. Responses are in UTC. A booking also returns its branch `timezone` for local display.
- **Money:** decimal strings, e.g. `"1900.00"`, with a `currencyCode`.
- **Pagination:** `?page=1&pageSize=20`; `pageSize` is at most 100.

### Public

| Method | Path                                                                                     | Description                                                                              |
| ------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| POST   | `/auth/register`                                                                         | Create a customer account                                                                |
| POST   | `/auth/login`                                                                            | Returns an access token and sets the refresh cookie                                      |
| POST   | `/auth/register-and-book`                                                                | `{ account, booking }`: creates a customer and their first booking, or neither           |
| POST   | `/auth/refresh`                                                                          | New access token; the refresh token is replaced on every use                             |
| POST   | `/auth/logout`                                                                           | Revokes the session                                                                      |
| GET    | `/countries`                                                                             | Active countries (`?hasCars=true`: only with cars, plus `cities`)                        |
| GET    | `/locations?country=TH`                                                                  | Active branches                                                                          |
| GET    | `/cars?country=&city=&locationId=&category=&transmission=&minSeats=&pickupAt=&returnAt=` | Cars that can be rented. With both dates, cars already booked in that window are hidden. |
| GET    | `/cars/options`                                                                          | Choices for the car filters and forms                                                    |
| GET    | `/cars/:id`                                                                              | Car details, images and add-on options                                                   |
| GET    | `/exchange-rates`                                                                        | Daily ECB rates per EUR (frankfurter.dev, cached) and currency-guess tables              |
| POST   | `/cars/:id/quote`                                                                        | Price breakdown and availability; stores nothing                                         |

### Logged in

| Method      | Path                    | Description                                                    |
| ----------- | ----------------------- | -------------------------------------------------------------- |
| GET / PATCH | `/users/me`             | Your profile                                                   |
| POST        | `/auth/change-password` | Signed in (`currentPassword`, `newPassword`)                   |
| POST        | `/bookings`             | Book a car; the server calculates the price                    |
| GET         | `/bookings?status=`     | Your bookings                                                  |
| GET         | `/bookings/:id`         | One of your bookings                                           |
| PATCH       | `/bookings/:id/status`  | `{ "status": "CANCELLED", "reason"? }`, allowed before pick-up |

### Admin

| Method               | Path                                                                   | Permission                                                                                               |
| -------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| GET                  | `/admin/bookings?status=&userId=&lateReturn=&locationId=&from=&to=&q=` | `bookings.manage`                                                                                        |
| GET                  | `/admin/bookings/:id`                                                  | `bookings.manage` (adds the status history)                                                              |
| PATCH                | `/admin/bookings/:id`                                                  | `bookings.manage` (`{ "adminNote" }`)                                                                    |
| PATCH                | `/admin/bookings/:id/status`                                           | `bookings.manage` (`{ "status", "reason"? }`; completing also takes `returnedAt`?, `lateFee`?)           |
| GET                  | `/admin/bookings/:id/late-fee?returnedAt=`                             | `bookings.manage` (suggested fee: extra rental time past a 30-minute grace)                              |
| GET                  | `/admin/reports/bookings?from=&to=`                                    | `reports.view` (counts and amounts by status, month and pick-up location; period is by pick-up time)     |
| GET / POST           | `/admin/car-models`                                                    | `cars.manage` (list; create with `rates: [{ currencyCode, hourlyRate, dailyRate }]`)                     |
| GET                  | `/admin/car-models/schema`                                             | `cars.manage`                                                                                            |
| GET / PATCH          | `/admin/car-models/:id`                                                | `cars.manage` (`rates` adds or replaces the listed currencies)                                           |
| GET / POST           | `/admin/cars`                                                          | `cars.manage` (a car is `modelId`, `locationId`, `licensePlate`, `color`, `mileageKm`)                   |
| GET / PATCH / DELETE | `/admin/cars/:id`, PATCH `/admin/cars/:id/status`                      | `cars.manage`                                                                                            |
| GET                  | `/admin/cars/schema`, POST `/admin/cars/images`                        | `cars.manage`                                                                                            |
| GET / POST           | `/admin/add-ons`                                                       | `cars.manage` (add-on catalogue; `code`, `name`, `description`?, `inputType`?: `CHECKBOX` or `QUANTITY`) |
| PATCH                | `/admin/add-ons/:id`                                                   | `cars.manage` (`name`, `description`, `inputType`, `isActive`)                                           |
| GET                  | `/admin/cars/:id/add-ons`                                              | `cars.manage` (what this car offers)                                                                     |
| PUT / DELETE         | `/admin/cars/:id/add-ons/:addOnId`                                     | `cars.manage` (`price`, `pricingUnit`, `maxQuantity`, 1 for a checkbox; currency follows the branch)     |
| POST                 | `/admin/countries`                                                     | `locations.manage` (`code`, `name`, `currencyCode`, `defaultTimezone`)                                   |
| POST                 | `/admin/locations`                                                     | `locations.manage` (`countryCode`, `code`, `name`, `city`, `address`, `timezone`, `phone`?)              |
| GET                  | `/admin/users?q=&status=&role=`                                        | `users.manage`                                                                                           |
| GET                  | `/admin/users/:id`                                                     | `users.manage`                                                                                           |
| PATCH                | `/admin/users/:id/status`                                              | `users.manage` (`{ "status" }`; admin accounts need the super admin)                                     |
| PUT                  | `/admin/users/:id/admin`                                               | super admin (`{ "isAdmin" }`)                                                                            |
| DELETE               | `/admin/users/:id`                                                     | super admin (soft delete; refused with open bookings)                                                    |
| GET                  | `/admin/audit-logs?entityType=&entityId=&actorId=&action=`             | `reports.view`                                                                                           |
| GET                  | `/admin/permissions`                                                   | super admin                                                                                              |
| GET                  | `/admin/roles`                                                         | super admin                                                                                              |
| PUT                  | `/admin/roles/:name/permissions`                                       | super admin (`{ "permissions": [...] }`)                                                                 |

## Business rules

### Booking status

```
PENDING ──► APPROVED ──► IN_PROGRESS ──► COMPLETED
   │     (only before the pick-up time)
   │            │
   │            ├──► NO_SHOW      (only after the pick-up time)
   │            └──► CANCELLED
   ├──► REJECTED                  (reason required)
   └──► CANCELLED                 (reason required for staff)
```

- **One source of rules:** the allowed changes live in `src/modules/bookings/booking.types.ts`, and the customer and admin endpoints both check them.
- **Customers** can only cancel, and only before pick-up.
- **Pending limit:** a customer may have 3 bookings waiting for approval. One not approved within 48 hours is cancelled automatically (checked every 10 minutes).
- **History:** every change adds a status-history row.

### Pricing

The rate in effect at pick-up applies. Times are judged in the **pick-up branch's timezone**.

1. Each full 24 hours is billed as one day at the daily rate.
2. The time left over is billed per started hour at the hourly rate.
3. That time becomes one more day instead when it is over 8 hours, or when the car comes back after 14:00 local time.

To pick add-ons, send `options: [{ "carOptionId", "quantity"? }]` to the quote or booking endpoint, using the ids from `GET /cars/:id`. `quantity` defaults to 1, so a `CHECKBOX` add-on only needs its id.

Add-ons are charged per booking, per started day or per hour. All sums are done in integer cents. The price is calculated on the server and stored with the booking, so later rate changes don't change existing bookings.

## Security

- **Passwords:** hashed with scrypt and a per-user salt, and compared in constant time.
- **Tokens:** the access token lives in memory only. The refresh token is in a cookie with `httpOnly`, `SameSite=strict` and `Secure` in production, and is limited to `/api/v1/auth`. It is replaced on every use, and the database stores only its hash.
- **Who can do what:**
  - **Roles:** each user has one or more, e.g. `SUPER_ADMIN`, `ADMIN`, `CUSTOMER`.
  - **Permissions:** each admin route checks one (e.g. `bookings.manage`), read from the database on every request, so a change applies immediately.
  - **Super admin** passes every check, and only the super admin can change role permissions and decide who is an admin.
  - **Account changes:** nobody can change their own account or a super admin's. Suspending or deactivating signs the user out. Staff routes and new bookings check the account at once; elsewhere an access token already issued lasts until it expires (15 minutes by default).
- **Validation:** every request's params, query and body go through Zod schemas that reject unknown fields. A client therefore cannot send its own `totalAmount`, `status` or `userId`. Malformed ids get a 400 before reaching the database.
- **Data exposure:** customers only see their own bookings; someone else's returns 404, so ids can't be probed. The public car view hides the licence plate and mileage.
- **Hardening:** security headers (helmet), a CORS allowlist, a 100 kb body limit, and rate limits per 15 minutes: 600 requests per IP overall, 20 per IP for sign-in, sign-up and password change, and 10 failed logins per account. Behind a reverse proxy set `TRUST_PROXY` and `PUBLIC_URL`.
- **Sessions:** a sign-in lasts at most 30 days, however often it is refreshed. Successful logins are in the audit log.
- **Known limit:** email addresses are not verified and there is no password reset; both need an email service.
- **Audit log:** admin actions, password changes and logins are written to `audit_logs` with actor, IP address and browser, plus before and after values where something changed. Changes are recorded in the same transaction.

## Database design

- **Money** is `numeric(12,2)` plus a currency code, never floating point.
- **Time** is stored as `timestamptz`, which keeps instants in UTC. Branches and bookings keep an IANA timezone, which drives local rules such as "returned after 14:00".
- **Snapshots:** a booking copies the customer details, rates, option names and prices at booking time, so it stays accurate when those change later.
- **Soft delete:** cars and users have `deletedAt`, so old bookings keep their references.
- **Models and cars:** `car_models` holds what identical cars share (specs, photos, prices); `cars` holds each vehicle's plate, colour, branch, status and mileage. A car can only be placed at a branch whose currency its model is priced in.
- **Versioned rates:** `car_model_rates` rows (per model and currency) have `effectiveFrom` and `effectiveTo`, so price changes can be scheduled ahead.
- **No double booking, enforced twice:**
  1. Creating a booking locks the car's row, then checks for overlapping bookings.
  2. The `bookings_no_overlap` exclusion constraint makes PostgreSQL itself reject an active booking (PENDING, APPROVED, IN_PROGRESS) whose `[pickupAt, returnAt)` range overlaps another for the same car. It holds even for code or SQL that skips the app. Another constraint, `bookings_return_after_pickup`, requires return to be after pick-up.
- **Hand-written constraints:** the schema format can't declare `bookings_no_overlap` or `bookings_return_after_pickup`, so they live in `prisma/constraints.ts`.
  - **Added by:** `npm run db:seed` (local only, wipes data) or `npm run db:constraints` (keeps data).
  - **Run `npm run db:constraints`** on any database that isn't seeded, such as production. To change an existing schema use `npm run db:update`: it runs `prisma db update`, which can drop the constraints, and then adds them back. No migrations are committed, so nothing else restores them.
  - **If it fails:** existing bookings may already break a rule, such as two active bookings overlapping on one car. Fix those rows and run `npm run db:constraints` again. The database user also needs permission to create the `btree_gist` extension.
  - **When changing `BLOCKING_STATUSES`** in `booking.types.ts`, update the status list in `constraints.ts` too, then run `npm run db:constraints`.
- **Permission keys** are defined in `src/modules/roles/role.types.ts`, so `role_permissions.permission` has no foreign key. The API rejects unknown keys and ignores any already stored. The `CUSTOMER` role can't be given permissions.
- **Indexes** match the queries: availability `(carId, pickupAt, returnAt)`, a customer's bookings `(userId, createdAt)`, the admin queue `(status, createdAt)`, and the audit trail `(entityType, entityId)`.

## Not built yet

- **Admin management** of users is limited to status, admin rights and deletion; staff can't create or edit accounts.
- **Payments**, **discounts and tax** (always `0.00` for now) and **email notifications**.
- **Shared file storage:** uploaded car photos are kept on the server's local disk (`uploads/`).
