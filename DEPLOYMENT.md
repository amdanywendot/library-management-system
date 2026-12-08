# Deployment Guide

## Platform layout

- **Database:** Supabase PostgreSQL.
- **API:** NestJS deployed as a Vercel Node.js Function from the `api/` project root.
- **Frontend:** React/Vite static site deployed from the `client/` project root.
- The Vercel projects are `library-management-system-api` and `library-management-system-client`.
- Supabase project: `library-management-system` (`jfuzyapgfvcwglkolvbe`).

## Supabase database

Use the selected Supabase project. In its **Connect** settings, configure:

- `DATABASE_URL`: Supabase transaction pooler URL (port `6543`) with `pgbouncer=true&sslmode=require` for the serverless Prisma client.
- `DIRECT_URL`: Supabase session pooler URL (port `5432`) with `sslmode=require` for Prisma migrations.

Keep both URLs private. Apply the committed Prisma migrations from `api/` before deploying:

```bash
npx prisma migrate deploy
```

Do not use `prisma migrate dev` or `prisma db push` against production.

## API deployment (`api/`)

The API Vercel project uses the `api/` directory as its root. `api/api/index.ts` initializes Nest once per function instance, and `api/vercel.json` rewrites all API paths through this function while preserving the original route in a query parameter. Its `vercel-build` script explicitly generates the Prisma client before building Nest, as Vercel dependency caching otherwise leaves the client stale. The empty `api/public/` directory satisfies Vercel's static output-directory requirement for the `Other` framework preset; the rewrite routes app requests to the function.

Both Vercel projects target Node.js 22.

Set these Vercel **Production** environment variables:

- `DATABASE_URL`: Supabase transaction pooler connection string.
- `DIRECT_URL`: Supabase session pooler connection string.
- `JWT_SECRET`: a randomly generated, private secret.
- `CLIENT_URL`: the exact production frontend origin, with no trailing slash.

The API rejects production startup if `JWT_SECRET` or `CLIENT_URL` is missing. Production deployment uses `CLIENT_URL=https://library-management-system-client-navy.vercel.app`. Deploy from the API directory:

```bash
cd api
vercel --prod
```

## Frontend deployment (`client/`)

The client Vercel project uses the `client/` directory as its root:

- Build command: `npm run build`
- Output directory: `dist`
- Set `VITE_API_URL` to the deployed API origin (no trailing slash). It is embedded at build time.
- Production uses `VITE_API_URL=https://library-management-system-api-murex.vercel.app`.

`client/vercel.json` provides the SPA fallback so direct visits to React routes load `index.html`. Deploy from the client directory after setting `VITE_API_URL`:

```bash
cd client
vercel --prod
```

## Deployment status and verification

The Supabase database is provisioned and all three Prisma migrations are applied. Production environment variables are configured in the Vercel projects; connection strings and JWT secret are stored as sensitive values and are not committed. The Vercel production projects are `amdanywendot/library-management-system-api` and `amdanywendot/library-management-system-client`.

Live URLs:

- Frontend: https://library-management-system-client-navy.vercel.app
- API: https://library-management-system-api-murex.vercel.app

The public frontend and its `/login` route returned HTTP 200. The API's `/books`, `/genres`, and `/spaces` endpoints returned HTTP 200 with the expected JSON responses and the configured frontend CORS origin. Registration, JWT profile lookup, and authenticated booking-list requests were smoke-tested; the temporary test user was removed. Requests from an untrusted browser origin received no CORS allow-origin header.

The database currently contains no seed records and there is no initial admin account. The catalog and available-space list are therefore empty. Create an admin through a controlled account-provisioning process and add catalog/space records before presenting the live app as populated.

Production was deployed from the local CLI, and Vercel creates preview deployments for pull requests. After merging, verify the production branch settings and deploy `main` if automatic production promotion is not enabled.

Before public use, complete these authenticated end-to-end checks:

1. Register a member and verify login.
2. Verify an unauthenticated visitor is redirected from `/booking`.
3. Create and cancel a booking; confirm a member only sees their own bookings.
4. Open a nested client route directly and verify the SPA rewrite.
5. Confirm the API accepts requests from the configured frontend origin and rejects other browser origins.

## Issues resolved in the deployment preparation

- Replaced the booking page's mock user with the JWT from login and scoped booking reads to the authenticated user.
- Restricted member booking queries so a supplied `userId` cannot expose another member's bookings.
- Made production startup fail if the JWT secret or allowed frontend origin is not configured.
- Added Vercel function routing and SPA rewrites, plus a separate Prisma migration connection URL for Supabase.
- Added `sslmode=require` to both Supabase connection URLs after Prisma could not connect without explicit TLS; verified connectivity and applied migrations successfully.
- Fixed Vercel's stale Prisma Client issue by running `prisma generate` as part of the production build.
- Added an empty API `public/` output folder for Vercel's `Other` preset and cleared the API project's static output-directory setting.
- Fixed multi-segment API routing by forwarding requests through one Vercel function and restoring the original path before Nest handles it.

## Screenshots

Screenshots of the production-configured frontend build are in `docs/screenshots/`.
