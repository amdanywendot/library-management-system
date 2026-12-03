# Library Management System

## Features

- Catalog & Book Search
- Book Detail & Reading List
- User Authentication & Role-Based Admin Routes
- Borrow Request Tracking
- Study Space Booking

## Tech Stack

- **Backend (`api/`)**: NestJS, Prisma, PostgreSQL, JWT Auth
- **Frontend (`client/`)**: React, Vite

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

### Frontend (`client/`)

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

## Screenshots

_Add screenshots here._

## Live URLs

- **Frontend**: _TBD_
- **Backend API**: _TBD_
