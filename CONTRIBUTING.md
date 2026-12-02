# Contributing to BoltSync Backend API

Thank you for contributing to the **BoltSync** backend repository! To keep our NestJS codebase clean, predictable, and safe for multi-developer collaboration, please follow the conventions and workflows outlined in this guide.

---

## Table of Contents

- [Development Workflow (GitHub Flow)](#development-workflow-github-flow)
- [Branch Naming Conventions](#branch-naming-conventions)
- [Commit Message Guidelines](#commit-message-guidelines)
- [Coding & Architecture Standards](#coding--architecture-standards)
- [Database, Prisma & Soft-Delete Rules](#database-prisma--soft-delete-rules)
- [Pull Request & Code Review Process](#pull-request--code-review-process)

---

## Development Workflow (GitHub Flow)

We use a streamlined **GitHub Flow** directly targeting `main`:

1. **Sync `main`:** Always pull the latest changes from `main` before starting new work:

```bash
git checkout main
git pull origin main

```

2. **Create a Feature/Fix Branch:** Never commit directly to `main`. Create a descriptive branch from `main`:

```bash
git checkout -b feat/uom-crud

```

3. **Develop & Verify Locally:** Make your changes, verify all endpoints via Swagger (`http://localhost:3001/api`), and ensure linting and builds pass (`npm run lint && npm run build`).
4. **Open a Pull Request:** Push your branch and open a PR targeting `main` using our Pull Request template.
5. **Review & Merge:** Once CI checks pass and at least **1 teammate approves** the PR, merge it into `main` (prefer **Squash and merge** to keep `main` history clean) and delete the feature branch.

---

## Branch Naming Conventions

Use the `<type>/<short-kebab-description>` format:

| Prefix      | Purpose                                                   | Example                               |
| ----------- | --------------------------------------------------------- | ------------------------------------- |
| `feat/`     | New feature, module, or CRUD endpoint                     | `feat/uom-crud`, `feat/sse-approvals` |
| `fix/`      | Bug fix or runtime error resolution                       | `fix/supplier-soft-delete`            |
| `refactor/` | Code restructuring without changing behavior              | `refactor/shared-pagination`          |
| `chore/`    | Tooling, CI/CD, dependencies, or config updates           | `chore/github-actions-ci`             |
| `docs/`     | Documentation updates (`README`, `CONTRIBUTING`, Swagger) | `docs/api-annotations`                |

---

## Commit Message Guidelines

We follow **Conventional Commits** so commit logs remain readable and self-documenting:

```text
<type>(<optional-scope>): <short imperative summary>

```

**Examples:**

- `feat(uom): add UnitOfMeasure model and CRUD endpoints`
- `refactor(products): standardize service methods to findAll and findOne`
- `refactor(common): implement shared PaginationQueryDto and PaginatedResponseDto`
- `fix(suppliers): handle foreign key check with soft delete`
- `chore(ci): add lint, build, and secret scan workflows`

---

## Coding & Architecture Standards

### 1. Standardized Service Method Naming

All NestJS service classes must follow a uniform CRUD naming convention rather than entity-specific suffixes (e.g., use `findAll()` inside `ProductsService`, not `getAllProducts()`):

- `create(dto)` — Create a new record.
- `findAll(query)` — Retrieve a paginated/filtered list of records.
- `findOne(id)` — Retrieve a single record by ID (throw `NotFoundException` if not found or soft-deleted).
- `update(id, dto)` — Update an existing record.
- `remove(id)` — Delete or soft-delete a record.

_Reserve descriptive verbs strictly for non-CRUD business operations (e.g., `adjustStock()`, `voidTransaction()`, `approveRequest()`)._

### 2. Shared Pagination

- Do **not** create module-specific pagination response files.
- Always extend `PaginationQueryDto` (from `src/common/dto/pagination-query.dto.ts`) for list query parameters and return `PaginatedResponseDto<T>` (from `src/common/dto/paginated-response.dto.ts`).

### 3. DTO Validation & Swagger Documentation

- Validate all incoming request payloads using `class-validator` and `class-transformer` decorators (`@IsString()`, `@IsInt()`, `@IsOptional()`, etc.).
- Annotate new endpoints and DTO properties with `@ApiTags()`, `@ApiOperation()`, `@ApiBearerAuth()`, and `@ApiProperty()` so Swagger UI (`/api`) stays up to date.

### 4. Security & Secrets

- **Never** hardcode API keys, database URLs, or JWT secrets in source files.
- If you add a new environment variable to `.env`, you **must** also add its placeholder key to `.env.example` and document it in `README.md`.

---

## Database, Prisma & Soft-Delete Rules

### 1. Never Edit Existing Migrations

- **Do not modify or delete** already-committed migration folders inside `prisma/migrations/`. Doing so breaks migration checksums for other developers and production databases.
- Always generate a new migration when modifying `prisma/schema.prisma`:

```bash
npx prisma migrate dev --name <descriptive_migration_name>

```

- If you update `prisma/seeds/`, verify that both `npx prisma db seed` and `npx prisma db seed -- --csv` run cleanly without errors.

### 2. Soft Deletion Policy

- Records tied to historical transactions, inventory logs, or relational foreign keys (e.g., Products, Suppliers, Customers, UOMs) **must use soft deletion** (`deletedAt` timestamp or `isActive: false`) instead of hard `prisma.<model>.delete()`.
- Always exclude soft-deleted records (`where: { deletedAt: null }`) in standard `findAll()` and `findOne()` queries unless explicitly querying archived items.
- Only use hard deletion for transient/unreferenced records or join records where permanent removal is safe.

---

## Pull Request & Code Review Process

Before requesting a review on your Pull Request:

1. **Code Quality:** Run `npm run lint` and `npm run build` locally with zero errors or TypeScript warnings.
2. **Manual Verification:** Test all new or modified endpoints in Swagger (`http://localhost:3001/api`) or Postman, including error cases (invalid payloads, missing IDs, unauthorized roles).
3. **Testing:** While legacy modules do not yet have full unit test coverage, adding Jest unit tests (`*.spec.ts`) for complex new business logic (e.g., UOM conversion math, stock adjustments, pricing rules) is strongly encouraged.
4. **PR Checklist:** Fill out all sections of the Pull Request template, clearly noting any new Prisma migrations or `.env` changes so your teammate knows to run `npx prisma migrate dev` after pulling.
