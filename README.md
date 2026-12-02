# BoltSync — Backend API

Backend REST API and real-time service for **BoltSync: Inventory, Sales, and Procurement Management System**, developed for **Chris Unli Bolts and Nuts Center Inc.**

Built with **NestJS**, **PostgreSQL**, **Prisma ORM**, and **Redis**, BoltSync digitizes retail and wholesale Point of Sale (POS) transactions, multi-unit (UOM) hardware inventory tracking across 8,000+ SKUs, procurement lifecycles, delivery tracking, and sales analytics.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Core Subsystems](#core-subsystems)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Migrations & Seeding](#database-migrations--seeding)
- [API Documentation](#api-documentation)
- [Available Scripts](#available-scripts)
- [Contributing](#contributing)

---

## Tech Stack

- **Framework:** NestJS (TypeScript / Node.js v22+)
- **Database:** PostgreSQL 16
- **ORM:** Prisma ORM
- **Cache & Pub/Sub:** Redis (Alpine)
- **Authentication:** JWT (Access & Refresh Tokens) with Role-Based Access Control (RBAC)
- **Documentation:** Swagger / OpenAPI
- **Containerization:** Docker & Docker Compose

---

## Core Subsystems

1. **Point of Sale (POS) & Transactions:** Retail and wholesale order processing, tiered/bulk pricing rules, multi-channel payments (Cash, GCash, Bank Transfer, Credit), and post-sale returns/exchanges.
2. **Inventory Management:** Real-time stock tracking across variable Units of Measure (base & alternative UOMs), bin location mapping, stock movement logs, and reorder point (ROP) alerts.
3. **Procurement Management:** Supplier management, purchase order (PO) creation, and incoming stock receiving.
4. **Forwarder & Delivery Tracking:** Courier logging and shipment lifecycle tracking (`Pending`, `Dispatched`, `Delivered`).
5. **Analytics & Reporting:** Fast-moving vs. slow-moving item analysis, revenue breakdowns by payment channel, and accounts receivable aging.
6. **Master Profiling:** Centralized catalog and profile management for products, UOMs, customers, suppliers, and staff roles.

---

## Prerequisites

Ensure the following are installed on your development machine:

- **Node.js** `v22.x` or higher & **npm**
- **Docker** & **Docker Compose**
- **Git**

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/RayEmanueleUntal/soft-eng-pos-api.git
cd pos-app-backend

```

### 2. Configure Environment Variables

Copy the example environment file and update the values for your local setup:

```bash
cp .env.example .env

```

### 3. Start PostgreSQL & Redis via Docker

Spin up the database and Redis containers in the background:

```bash
docker compose up -d pos-db pos-redis

```

_(Optional)_ To also run **Prisma Studio** visually on port `5555`:

```bash
docker compose up -d prisma-studio

```

### 4. Install Dependencies & Generate Prisma Client

```bash
npm install
npx prisma generate

```

### 5. Run Database Migrations & Seed Data

Apply the database schema and populate initial records:

```bash
npx prisma migrate dev
npx prisma db seed

```

### 6. Start the Development Server

```bash
npm run start:dev

```

The API server will start on **`http://localhost:3001`** (or your configured `API_PORT`).

---

## Environment Variables

Create a `.env` file in the root directory based on `.env.example`. **Never commit your `.env` file to version control.**

| Variable                 | Description                                          | Example / Default                                                                           |
| ------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `DB_USER`                | PostgreSQL username                                  | `postgres`                                                                                  |
| `DB_PASSWORD`            | PostgreSQL password                                  | `your_secure_password`                                                                      |
| `DB_NAME`                | PostgreSQL database name                             | `pos_inventory_dev`                                                                         |
| `DB_PORT`                | Host port mapped to PostgreSQL (`5432` in container) | `5435`                                                                                      |
| `API_PORT`               | Port where the NestJS server listens                 | `3001`                                                                                      |
| `STUDIO_PORT`            | Host port for Prisma Studio                          | `5555`                                                                                      |
| `NODE_ENV`               | Application environment (`development`               | `production`)                                                                               | `development` |
| `DATABASE_URL`           | Full PostgreSQL connection string used by Prisma     | `postgresql://postgres:your_secure_password@localhost:5435/pos_inventory_dev?schema=public` |
| `REDIS_URL`              | Redis connection URL                                 | `redis://localhost:6379`                                                                    |
| `JWT_SECRET`             | Secret key for signing access tokens                 | `change_me_access_secret`                                                                   |
| `JWT_REFRESH_SECRET`     | Secret key for signing refresh tokens                | `change_me_refresh_secret`                                                                  |
| `JWT_ACCESS_EXPIRATION`  | Access token lifespan                                | `15m`                                                                                       |
| `JWT_REFRESH_EXPIRATION` | Refresh token lifespan                               | `7d`                                                                                        |

---

## Database Migrations & Seeding

### Applying Migrations

Whenever `prisma/schema.prisma` is updated:

```bash
npx prisma migrate dev --name <descriptive_migration_name>

```

### Seeding Options

BoltSync provides two seeding modes depending on your testing needs:

- **Quick Seed (Minimal sample dataset — ~4–5 products):**

```bash
npx prisma db seed

```

- **Full CSV Catalog Seed (Imports `Products - Base UOMs.csv` and `Products - Alt UOMs.csv` from `prisma/seeds/data/`):**

```bash
npx prisma db seed -- --csv

```

---

## API Documentation

Once the server is running, interactive Swagger API documentation is available at:

```text
http://localhost:3001/api

```

Use the **Authorize** button in Swagger UI with a valid Bearer JWT token from `/auth/signin` to test protected endpoints.

---

## Available Scripts

| Command             | Description                                   |
| ------------------- | --------------------------------------------- |
| `npm run start`     | Start the application                         |
| `npm run start:dev` | Start in watch mode for local development     |
| `npm run build`     | Compile TypeScript into the `dist/` directory |
| `npm run lint`      | Run ESLint across the codebase                |
| `npm run format`    | Format code using Prettier                    |
| `npm run test`      | Run unit tests with Jest                      |
| `npm run test:e2e`  | Run end-to-end tests                          |
| `npm run test:cov`  | Generate test coverage report                 |

---

## Contributing

Please read [CONTRIBUTING.md](https://github.com/RayEmanueleUntal/soft-eng-pos-api/blob/main/CONTRIBUTING.md) before creating branches or opening Pull Requests to ensure consistent code formatting, service naming conventions, and Prisma migration practices.
