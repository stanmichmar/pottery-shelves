## Plan: Integrate Pottery Shelves into Asmbly Classes Site

Rewrite the pottery-shelves Next.js/React app as a SvelteKit sub-route (`/pots`) within the asmbly-classes project. The pottery data lives in a **separate PostgreSQL database** on the same server (full isolation). All ~15 API routes and 3 pages are rewritten as Svelte components and SvelteKit endpoints. Auth reuses the existing Neon CRM flow; styles adopt Tailwind v3 + DaisyUI conventions.

---

### Part 1 — Port the Application

#### Step 1: Create the pottery Prisma schema alongside the classes schema

Follow the established pattern: the classes schema was unified to a shared `classes-prisma/` directory at the repo root (referenced by both `app/` and `cron-service/` via `"schema": "../classes-prisma/schema.prisma"`). Create a parallel `pots-prisma/` directory at the repo root:

- **`pots-prisma/schema.prisma`** — define `shelves`, `assignments`, `current_assignments` (as a Prisma view), `app_settings`, and `change_log` tables, mirroring the Supabase schema and its 10 migrations from pottery-shelves. Use a separate generator output: `output = "../node_modules/@prisma/pots-client"`. The datasource reads `POTS_DATABASE_URL`.
- **`pots-prisma/migrations/`** — create an initial migration consolidating the base schema and all 10 migration files (settings, FK cascade, shelf labels, super user, member type, shelf hold, unify pair emails, schedule settings, change log).
- **`app/package.json`** — add a `"pots-prisma"` entry: `{ "schema": "../pots-prisma/schema.prisma" }` and update `deploy:prod` / `deploy:dev` scripts to also run `prisma generate --schema ../pots-prisma/schema.prisma`.
- **`app/src/lib/pots/postgres.js`** — export a dedicated `PrismaClient` from `@prisma/pots-client`, entirely separate from the classes `prisma` instance in `$lib/postgres.js`.

#### Step 2: Add the `/pots` route group with its own layout

Create `src/routes/(pots-app)/pots/+layout.svelte` with a simplified nav (ceramics wordmark, back-to-classes link) using DaisyUI classes. This layout **does not import or reference** any classes data models. Add sub-routes:

- `+page.svelte` (login) — email input + role toggle, rewritten from the React `page.tsx`
- `member/+page.svelte` — rewrite `MemberFlow.tsx` as Svelte with reactive `$:` blocks replacing `useState`/`useMemo`
- `admin/+page.svelte` — rewrite `AdminDashboard.tsx` (including `UnitsView`, `SettingsView`, `HistoryView`) as Svelte components

All data fetching in these pages calls the `/pots/api/` endpoints (Step 3), never classes data models.

#### Step 3: Rewrite API routes as SvelteKit server endpoints

Create `src/routes/(pots-app)/pots/api/` mirroring the pottery API structure:

- `shelves/+server.js`, `claim/+server.js`, `vacate/+server.js`, `check-member/+server.js`
- `member/assignments/+server.js`, `member/move/+server.js`, `member/update/+server.js`
- `admin/shelves/+server.js`, `admin/assignments/+server.js`, `admin/assign/+server.js`, `admin/move/+server.js`, `admin/audit/+server.js`, `admin/history/+server.js`, `admin/settings/+server.js`, `admin/units/+server.js`, `admin/admins/+server.js`, `admin/me/+server.js`, `admin/notify-lapsed/+server.js`

Each imports only from `$lib/pots/` helpers — never from `$lib/postgres.js`.

#### Step 4: Port helper libraries into `$lib/pots/`

| Source (pottery-shelves) | Target (`app/src/lib/pots/`) | Changes |
|---|---|---|
| `lib/supabase.ts` | `postgres.js` | Replace Supabase client with Prisma `@prisma/pots-client`; rewrite queries as Prisma calls |
| `lib/neon.ts` | `neon.js` | Direct port (plain `fetch`); remove TypeScript types (or keep as JSDoc); reuse existing `NEON_ORG_ID` / `NEON_API_KEY` env vars already in `secrets.js` |
| `lib/email.ts` | `email.js` | Replace Resend with calls to `sendMIMEmessage` imported from the existing `$lib/server/gmailEmailFactory.js`. No new dependency — `nodemailer` is already in `app/package.json` and `GMAIL_USER`/`GMAIL_PASS` are already exposed via `secrets.js`. Use `notification@asmbly.org` as the `from` address to match the established pattern. |
| `lib/changelog.ts` | `changelog.js` | Replace Supabase insert with pots Prisma `change_log.create()`; remove `@supabase/ssr` and `next/headers` imports |
| `lib/utils.ts` | `utils.js` | Direct port of `mateOf()` |

No new npm dependencies are needed for email — `nodemailer`, `GMAIL_USER`, and `GMAIL_PASS` are already wired up in the classes app.

#### Step 5: Integrate auth with the existing Neon session system

- **Admin auth**: Reuse the classes app's `validateSessionToken` already running in `hooks.server.js`. The existing hook populates `event.locals.user` / `event.locals.session` for all routes including `/pots`. Add an admin allow-list check in the pots API admin endpoints — either against the pots `app_settings.super_users` column or a dedicated `pots_admins` table.
- **Member auth**: Email-only Neon CRM lookup via `$lib/pots/neon.js` — no session required, matches the existing pottery-shelves flow.
- **Isolation**: `hooks.server.js` passes auth context through but `/pots` routes never import or call the classes Prisma client.

#### Step 6: Adapt styles to the classes site design system

Replace pottery's zinc-950 dark theme and `#b24a9a` accent with DaisyUI's `ceramics` color token (`#b34a9a`, already defined in `tailwind.config.js`) and `base-100`/`base-content` semantic classes. Use DaisyUI `btn`, `card`, `input`, `alert`, and `badge` components instead of raw Tailwind utility classes. Update `tailwind.config.js` content paths to include `src/routes/(pots-app)/**/*.{svelte,js,ts}`.

#### Step 7: Database provisioning in Docker Compose (development)

The existing `compose.yaml` Postgres container serves one database. For development (`compose.dev.yaml`):

- Add an init script at `db/docker-entrypoint-initdb.d/create-pots-db.sql` that creates the `pots` database and a restricted `pots_user` with `CONNECT` privilege only on `pots` and **no grants** on the classes database. This script is automatically executed by Postgres on first cluster initialization, so it works cleanly for new dev environments.
- Mount the init script directory in the `db` service in `compose.dev.yaml`: `./db/docker-entrypoint-initdb.d:/docker-entrypoint-initdb.d`.
- Add `pots-postgres-user` and `pots-postgres-password` Docker secrets (files at `./secrets/pots-postgres-user.txt` and `./secrets/pots-postgres-password.txt`).
- Thread those secrets into the `app` service in `compose.dev.yaml` alongside the existing `postgres-user`/`postgres-password` secrets.
- Extend `entrypoint.sh` to also read the pots secret files, construct `POTS_DATABASE_URL="postgresql://pots_user:...@db:${POSTGRES_PORT}/pots?schema=public"`, export it, and run `npx prisma migrate deploy --schema ../pots-prisma/schema.prisma` before starting the app.

> **Note on `docker-entrypoint-initdb.d`:** Postgres only executes init scripts on first cluster initialization (i.e., when the data volume is empty). See Step 8 for how to provision the database on a production server with an already-running cluster.

#### Step 8: Production database provisioning

Production uses an already-running Postgres container with a persistent `postgres` volume — `docker-entrypoint-initdb.d` scripts are ignored on a live cluster. Production provisioning is therefore a one-time manual operation performed against the running `db` container, following the same pattern used when the classes database was first set up.

**One-time provisioning (run once on the production host before first deploy):**

```bash
# Open a psql session inside the running db container as the superuser
docker exec -it app-db-1 psql -U $(cat ./secrets/postgres-user.txt)

-- Inside psql:
CREATE DATABASE pots;
CREATE USER pots_user WITH PASSWORD '<strong-password>';
GRANT CONNECT ON DATABASE pots TO pots_user;
\c pots
GRANT USAGE ON SCHEMA public TO pots_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO pots_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pots_user;
```

**Credential wiring for the production app:**

- Write the pots credentials to new secret files: `./secrets/pots-postgres-user.txt` and `./secrets/pots-postgres-password.txt` on the production host.
- Add `pots-postgres-user` and `pots-postgres-password` entries to the `secrets:` block in `compose.yaml`.
- Mount both secrets into the `app` and `cron` services in `compose.yaml`.
- Extend `entrypoint.sh` to read the pots secret files and export `POTS_DATABASE_URL`, mirroring the existing `DATABASE_URL` construction:

```bash
POTS_PG_USER=$(cat /run/secrets/pots-postgres-user) \
&& export POTS_PG_USER \
&& POTS_PG_PASSWORD=$(cat /run/secrets/pots-postgres-password) \
&& export POTS_PG_PASSWORD \
&& POTS_DATABASE_URL="postgresql://${POTS_PG_USER}:${POTS_PG_PASSWORD}@db:${POSTGRES_PORT}/pots?schema=public" \
&& export POTS_DATABASE_URL \
&& npx prisma generate --schema ../pots-prisma/schema.prisma \
&& npx prisma migrate deploy --schema ../pots-prisma/schema.prisma
```

- Update `app/package.json` `deploy:prod` script to run `prisma migrate deploy` for both schemas in sequence.
- Update the production `Dockerfile` to `COPY pots-prisma/ /usr/src/pots-prisma/` alongside the existing `classes-prisma/` copy, and add a second `RUN npx prisma generate --schema /usr/src/pots-prisma/schema.prisma` in the builder stage.
- For the cron-service Lambda: add `/pots-db/dsn` to SSM Parameter Store and extend `getSSMParams()` in `handler.js` to fetch it — this is the same DSN constructed above, stored as an encrypted SSM SecureString rather than a Docker secret.

**Summary of production differences vs. development:**

| Concern | Dev (`compose.dev.yaml`) | Prod (`compose.yaml`) |
|---|---|---|
| Database creation | Auto-run via `docker-entrypoint-initdb.d` on first volume init | One-time manual `psql` on live container |
| Credentials | Docker secret files in `./secrets/` | Docker secret files on production host + SSM SecureString for cron Lambda |
| `POTS_DATABASE_URL` | Built in `entrypoint.sh` from secret files | Built in `entrypoint.sh` from secret files (same mechanism) |
| Migrations | `prisma migrate deploy` in `entrypoint.sh` | `prisma migrate deploy` in `entrypoint.sh` (same) — migrations after first deploy are automatic |

---

### Part 2 — Cron Jobs

The pottery-shelves app has three data-refresh jobs. All three are added **inside the existing `cron-service`** as a `pots/` subdirectory, following the established shared-schema pattern by pointing at `../pots-prisma/schema.prisma`.

#### New jobs

| Job | Schedule | Trigger source |
|---|---|---|
| `potsMembershipAudit` | Configurable (daily/weekly/monthly, per `app_settings`) | EventBridge rule, `cronType: "potsMembershipAudit"` |
| `potsRosterExport` | Configurable (weekly/monthly, per `app_settings`) | EventBridge rule, `cronType: "potsRosterExport"` |
| `potsAutoVacateLapsed` | Weekly (fixed, Sunday 08:00 CT) | EventBridge rule, `cronType: "potsAutoVacateLapsed"` |

#### `potsMembershipAudit` (`cron-service/pots/membershipAudit.js`)

1. Read `app_settings` row — skip execution if `audit_auto_run` is `false`.
2. Check whether today matches the configured `audit_frequency` + `audit_day_of_week`/`audit_day_of_month`.
3. Query `current_assignments` for all non-vacated rows; deduplicate by `member_email`.
4. Call the Neon CRM API (`getMemberByEmail`) for each unique email.
5. Write the resolved `neon_membership_status` back to `assignments` via the pots Prisma client.
6. Update `app_settings.last_audit_at`.
7. If `audit_auto_email` is `true` and `audit_recipients` is non-empty, build a CSV and send via `sendMIMEmessage` (Gmail/Nodemailer), the same mechanism used by the classes cron-service.

#### `potsRosterExport` (`cron-service/pots/rosterExport.js`)

1. Read `app_settings` — skip if `export_auto_email` is `false`.
2. Check `export_frequency` + `export_day_of_week`/`export_day_of_month` against today.
3. Query full `shelves` + `current_assignments`.
4. Build CSV (unit, slot, type, status, member name, email, claimed date, membership status).
5. Email CSV to `export_recipients` via `sendMIMEmessage`; update `app_settings.last_export_at`.

#### `potsAutoVacateLapsed` (`cron-service/pots/autoVacateLapsed.js`)

1. Query current assignments where `neon_membership_status IN ('Lapsed', 'Inactive')` and the status was set more than `lapsed_grace_days` (from `app_settings`, default 5) days ago.
2. Mark each vacated (`vacated_at = NOW()`, `vacated_by = 'system'`).
3. Insert `change_log` rows.
4. Send `sendLapsedNotice` emails via `sendMIMEmessage` (the same Gmail transporter already used by the cron-service).
5. Log summary to stdout (CloudWatch via existing log group).

#### Cron infrastructure changes

**`cron-service/pots/prismaClient.js`**:
```js
import { PrismaClient } from '@prisma/pots-client'
export const potsPrisma = new PrismaClient()
```

**`cron-service/package.json`** — no new dependencies needed for email. The pots task files import `sendMIMEmessage` from the existing `../prisma/gmailEmailFactory.js`, which is already present in the cron-service and already accepts `config.GMAIL_USER` / `config.GMAIL_PASS` as parameters. Add only the second prisma config pointing at `../pots-prisma/schema.prisma` with output `../node_modules/@prisma/pots-client`.

**`cron-service/Dockerfile`** — add `COPY pots-prisma/ /pots-prisma/` and a second `RUN npx prisma generate --schema /pots-prisma/schema.prisma` step.

**`cron-service/handler.js`** — add three new `cronType` branches (`potsMembershipAudit`, `potsRosterExport`, `potsAutoVacateLapsed`). Extend `getSSMParams` to also fetch `/pots-db/dsn`. `GMAIL_USER` and `GMAIL_PASS` are already fetched and passed via `config` to all existing cron jobs — the pots tasks reuse them identically.

**`cron-service/crontab.txt`** (local dev only; production uses EventBridge):
```
0 6 * * * node /usr/src/app/pots/membershipAudit.js > /proc/1/fd/1 2>&1
0 6 * * * node /usr/src/app/pots/rosterExport.js > /proc/1/fd/1 2>&1
0 8 * * SUN node /usr/src/app/pots/autoVacateLapsed.js > /proc/1/fd/1 2>&1
```

**AWS SSM** — add one new Parameter Store path:
- `/pots-db/dsn` — connection string for the `pots` database (same value as `POTS_DATABASE_URL` constructed in `entrypoint.sh`; stored as a SecureString)

No new email credentials are needed. `GMAIL_USER`, `GMAIL_PASS` are already in SSM at `/gmail/user` and `/gmail/password` respectively and are already fetched by `getSSMParams()`.

---

### Part 3 — Manual Trigger for Cron Tasks

The pottery admin UI (and potentially future apps) should be able to trigger background tasks on-demand — e.g. "Run Audit Now" or "Export Roster Now" from the Settings view. Below are three approaches, with tradeoffs and a recommendation.

#### Option A: SvelteKit API endpoints that run the task in-process

The simplest approach. The admin API endpoints (`/pots/api/admin/audit`, `/pots/api/admin/export`) already exist from the pottery port. They execute the same logic the cron job would, but inline in the SvelteKit server process.

| Pros | Cons |
|---|---|
| No new infrastructure; already partially implemented by porting the existing admin API routes | Long-running tasks (e.g. auditing 200+ members against Neon CRM) block a server worker for the duration |
| Returns results directly to the caller — the admin sees success/failure immediately | If the SvelteKit process restarts mid-task, work is lost |
| Code is shared: cron scripts and API endpoints import the same `$lib/pots/` helpers | No retry or dead-letter behavior; errors are only visible if the admin is watching |
| No additional secrets or IAM permissions needed | Duplicate code paths if cron scripts and API endpoints diverge |

#### Option B: SvelteKit API invokes the Lambda cron handler directly

The admin API endpoint uses the AWS SDK (`@aws-sdk/client-lambda`) to invoke the existing cron-service Lambda function with the appropriate `cronType` payload. The Lambda runs the task in its own container exactly as the scheduled EventBridge trigger does.

| Pros | Cons |
|---|---|
| Single code path — the same Lambda handler runs regardless of trigger source | Adds `@aws-sdk/client-lambda` as a dependency to the SvelteKit app |
| Lambda has its own timeout, memory, and retry semantics — won't block the web server | Requires IAM permissions for the app container/role to invoke the Lambda |
| Task runs in an isolated process with its own DB connection | Response is async — the admin UI must poll or accept a "task submitted" acknowledgment rather than immediate results |
| Naturally supports both auto-schedule (EventBridge) and manual trigger (SDK invoke) | Adds operational complexity; harder to test locally without Lambda emulation |

#### Option C: Shared task queue via database-backed job table

Create a `pots_task_queue` table. The admin API inserts a row (`task_type`, `status = 'pending'`, `requested_by`, `requested_at`). A lightweight poller in the cron-service (or a new EventBridge rule firing every 1–2 minutes) picks up pending rows and executes them.

| Pros | Cons |
|---|---|
| Clean separation — the app only writes a row, never executes heavy logic | Adds latency (1–2 minute polling interval) unless you add a push notification |
| Full audit trail of every manual trigger in the database | More moving parts: the queue table, a poller, status updates |
| Works identically in local Docker and production AWS | The poller must handle concurrency (locking, idempotency) |
| Extensible to any future app that needs background tasks | Over-engineered for the current scale of 3 tasks |

#### Recommendation: Option A (in-process), with preparation for Option B

Start with **Option A** — the admin API endpoints run the task logic inline. This is already being built as part of the port (the existing pottery-shelves `/api/admin/audit` and Settings export endpoints do exactly this). The cron scripts in `cron-service/pots/` should import shared helper modules from a common location so the logic is not duplicated:

1. Place core task logic (audit, export, auto-vacate) in pure functions within `pots-prisma/tasks/` or `cron-service/pots/tasks/` — these accept a Prisma client and config object, return results, and have no framework dependencies.
2. The SvelteKit admin API endpoints import and call these functions directly, passing the pots Prisma client from `$lib/pots/postgres.js`.
3. The cron-service Lambda handler also calls these same functions, passing the pots Prisma client from `cron-service/pots/prismaClient.js`.

This eliminates code duplication and means a future switch to **Option B** (Lambda invoke) is just swapping the call site in the admin API from "call function directly" to "invoke Lambda." No task logic changes.

If task execution times grow problematic (e.g. audits taking >30 seconds and blocking workers), migrate the admin trigger to Option B by adding `@aws-sdk/client-lambda` and changing the admin API to fire-and-forget with a polling status endpoint.

---

### Further Considerations

#### Dependency version alignment

The classes app uses Tailwind v3, ESLint v8, Svelte 4, and SvelteKit 2. The pottery-shelves app uses Tailwind v4, ESLint v9, Next.js 16, and React 19. Since everything is rewritten into the classes stack, **no new framework or email dependencies are introduced**. `nodemailer` is already in `app/package.json` and the Gmail sender (`$lib/server/gmailEmailFactory.js`) is already implemented. Prisma `@prisma/pots-client` is generated from the same Prisma version (`^5.6.0`) already in use.

#### Isolation guarantee

The pots Prisma client is generated into a distinct output path (`@prisma/pots-client`) so the classes `PrismaClient` import (`@prisma/client`) and the pots one can never be confused at the module level. The pots database user in Postgres has `CONNECT` privilege only on the `pots` database and no grants on the classes database schema.

---

### Future: Framework for Hosting Additional Sub-Applications

If additional small apps need to be hosted alongside classes and pots, the following framework improvements would reduce per-app boilerplate:

#### 1. Standardized sub-app directory convention

Establish a pattern that each sub-app follows:

```
{app-name}-prisma/          # repo root: shared Prisma schema + migrations
  schema.prisma              # output = "../node_modules/@prisma/{app-name}-client"
  migrations/
app/src/lib/{app-name}/      # server-side helpers (postgres, email, neon, etc.)
  postgres.js                # PrismaClient from @prisma/{app-name}-client
app/src/routes/({app-name}-app)/{url-prefix}/
  +layout.svelte             # sub-app layout (nav, branding)
  +page.svelte               # entry page
  api/                       # SvelteKit API endpoints
cron-service/{app-name}/     # cron job scripts (if needed)
  tasks/                     # pure task functions (shared with API)
  prismaClient.js
```

New apps follow this layout without modifying any classes code. The route group `({app-name}-app)` ensures the sub-app gets its own layout without affecting the root.

#### 2. Database provisioning automation

Extend the `db/docker-entrypoint-initdb.d/` init script pattern to accept a list of databases from an env var (e.g. `EXTRA_DATABASES=pots,prints,laser-queue`). Each gets its own user with `CONNECT` privileges limited to its own database. In production, a Terraform/CDK module could provision each database and store the DSN in SSM under `/{app-name}-db/dsn`.

#### 3. Shared cron-service pattern

The Lambda handler's `cronType` dispatch is already extensible. Future apps add their `cronType` branches and import task modules from their own subdirectory. The Dockerfile would loop over all `*-prisma/schema.prisma` files to generate clients:

```dockerfile
COPY classes-prisma/ /classes-prisma/
COPY pots-prisma/ /pots-prisma/
# Future: COPY prints-prisma/ /prints-prisma/
RUN for schema in /*-prisma/schema.prisma; do npx prisma generate --schema "$schema"; done
```

#### 4. Shared configuration registry

Create a lightweight `app-registry.js` at the repo root (or in `app/src/lib/`) that maps each sub-app to its config:

```js
export const apps = {
  pots:   { prefix: '/pots',   dbEnv: 'POTS_DATABASE_URL',   prisma: '@prisma/pots-client' },
  // prints: { prefix: '/prints', dbEnv: 'PRINTS_DATABASE_URL', prisma: '@prisma/prints-client' },
}
```

This can drive automated Tailwind content path generation, CSP connect-src allow-listing in `svelte.config.js`, and health-check endpoints.

#### 5. Infrastructure requirements for additional apps

| Concern | What's needed per new app |
|---|---|
| **Database** | A new Postgres database + restricted user within the existing Postgres container (dev) or managed instance (prod). New SSM param `/{app}-db/dsn`. |
| **Prisma** | A new `{app}-prisma/` directory with schema, migrations, and generator output path. Both `app/` and `cron-service/` reference it. |
| **Auth** | Decide per-app: reuse classes session auth (admin), Neon CRM email check (member), or no auth (public). No new auth infrastructure needed. |
| **Email** | Shared Gmail account (`notification@asmbly.org`) via `nodemailer` — already in `app/` and `cron-service/`. Per-app `from` display name configurable; `GMAIL_USER`/`GMAIL_PASS` are already in SSM and `secrets.js`. |
| **Cron** | New `cronType` entries in `handler.js`. New EventBridge rules in production. New task files under `cron-service/{app}/`. |
| **Deployment** | No new containers. The SvelteKit app and cron Lambda both grow to include the new code. Docker image size increases modestly per schema. |
| **Routing / CDN** | Caddy reverse proxy needs no changes — all sub-apps are served by the same SvelteKit process on port 3000 under distinct URL prefixes. |

