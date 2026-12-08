# Library Management System

## Features

- Catalog & Book Search
- Book Detail & Reading List
- User Authentication & Role-Based Admin Routes
- Member borrow requests and loan tracking
- Admin catalog, borrow-request, and booking management
- Study Space Booking

## Tech Stack

- **Backend (`api/`)**: NestJS, Prisma, PostgreSQL, JWT Auth
- **Frontend (`client/`)**: React, Vite
- **Database hosting**: Supabase
- **Application hosting**: Vercel (frontend and NestJS API function)

## Setup Instructions

### Prerequisites

- Node.js
- PostgreSQL

### Backend (`api/`)

```bash
cd api
cp .env.example .env
npm install
npx prisma migrate dev
npm run start:dev
```

For local development, set `DATABASE_URL` and `DIRECT_URL` to your PostgreSQL connection. Set `JWT_SECRET` to a local development secret and `CLIENT_URL` to the Vite origin (`http://localhost:5173`).

### Frontend (`client/`)

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

## Verification

```bash
cd api
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run build

cd ../client
npm run build
```

## Screenshots

Screenshots use sample records from the local preview.

![Catalog preview](docs/screenshots/library-catalog.png)

![Login](docs/screenshots/login.png)

![Admin borrow-request management](docs/screenshots/admin-borrow-requests.png)

## Live URLs

- **Frontend**: https://library-management-system-client-navy.vercel.app
- **Backend API**: https://library-management-system-api-murex.vercel.app
