# Boroho Business Suite

A Next.js workspace for Boroho retail operations. Authentication, account status, role assignment, store scope and the active business workflows are backed by PostgreSQL. Orders, catalogue, inventory, purchases, customers and expenses read and write through authenticated APIs; there is no browser-local business-data fallback. Courier bookings are recorded manually from a real carrier name and consignment reference—no carrier API booking is simulated.

## Run locally

Requirements: Node.js 20.9+, pnpm 10, and PostgreSQL 17 or later.

Start the local database (Docker Compose is provided):

```sh
docker compose up -d postgres
```

1. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `APP_URL` and a unique `BETTER_AUTH_SECRET` (at least 32 characters). `APP_URL` must be the origin used to open the app.
2. Install packages and generate the Prisma client:

   ```sh
   pnpm install
   pnpm prisma:generate
   ```

3. Apply migrations and create the first administrator:

   ```sh
   pnpm db:deploy
   pnpm db:seed
   ```

   Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME` and a unique `SEED_ADMIN_PASSWORD` (12–128 characters) in the provisioning environment before running the seed. The example password is deliberately rejected. The seed creates the permission catalog, a protected Administrator role, a least-privilege Staff role and the initial administrator account. It never prints passwords and does not reset, reactivate or elevate an existing account on reruns. If a non-administrator role already uses the name `Administrator`, the seed stops rather than promoting it. Keep bootstrap credentials out of Git and remove them from the runtime environment after provisioning.

4. Start the app with `pnpm dev`, then sign in at `/login` using the provisioned administrator account. Public self-registration is disabled; admins create additional users from **Settings → Users & permissions**.

## Access management

- Better Auth stores credential accounts and sessions in the existing PostgreSQL tables. Passwords are hashed; public registration is disabled.
- User and role management APIs require an authenticated, authorized actor. User creation requires a role, a 12-character minimum initial password and explicit store assignments.
- Role permissions and store access are enforced independently. Regular roles cannot receive administrator-only permissions; the protected Administrator role cannot be edited or deleted.
- Account deactivation is checked during sign-in and by protected API requests. The final active administrator cannot be deactivated or demoted.
- Role and user changes are written to the activity log. No password hash or initial password is returned to the browser or written to the audit log.

## Environment and data safety

The `.env.example` values are placeholders. Never use them with a production database. Run migrations only against a database intended for this deployment; do not point migration commands at a production or existing business database without an approved backup and release plan. `pnpm db:deploy` refuses to apply migrations to a non-empty public schema without completed migration history; reconcile any existing database with an explicit, reviewed baseline plan instead of bypassing that guard. A persistent PostgreSQL service is required for sign-in and access management.

The integration suite requires a disposable PostgreSQL database named for testing. Create one and run the suite with:

```sh
docker compose exec postgres createdb -U bms bms_test
pnpm test:integration
```

`TEST_DATABASE_URL` in `.env` must point to that dedicated database. The suite drops and recreates its `public` schema before applying every committed migration; never point it at business data. Unit tests remain database-free.

The overview and business screens read from PostgreSQL. An empty database displays empty states until stores, products, customers and orders are created; the seed creates only access-control records and the first administrator.
