# Deployment Guide

## Backend (`api/`)

_Placeholder for NestJS API deployment steps (environment variables, database migrations, build, and start commands)._

## Frontend (`client/`)

**Platform:** a static host such as Vercel or Netlify.

**Build settings**
- Root directory: `client`
- Install command: `npm install`
- Build command: `npm run build`
- Output directory: `dist`

**Environment variables**
- `VITE_API_URL`: the address of the deployed backend, for example `https://your-api.onrender.com`. Do not use `localhost` in production. Set it in the hosting dashboard, not in a committed `.env` file.

**Routing**
Single-page app routes such as `/books/3` need a rewrite rule so the host sends every path to `index.html`. On Vercel, add a `vercel.json` with a rewrite from `/(.*)` to `/index.html`. On Netlify, add a `_redirects` file with `/* /index.html 200`.

**Issues hit and fixed**
- Blank page after deploy: check `VITE_API_URL` was set before the build, since Vite reads it at build time.
- CORS errors in the browser: the backend must allow the frontend's exact deployed URL in `app.enableCors()`.
