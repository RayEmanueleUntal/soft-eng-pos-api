---
name: Feature / Refactor Task
about: Propose a new endpoint, database model change, or backend refactoring task
title: 'feat(<module>): '
labels: enhancement
assignees: ''
---

## Objective

<!-- What feature, endpoint, or refactoring task needs to be built, and which BoltSync subsystem does it support? -->

## Proposed Implementation

- **Module / Files Affected:** (e.g., `src/uom/`, `prisma/schema.prisma`, `src/common/`)
- **Endpoints / Events:** (e.g., `GET /uom`, `POST /uom`, or SSE event `approval.requested`)
- **Database / Prisma Changes:** (Note if a new migration or seed update is needed)

## Acceptance Criteria

- [ ] Endpoint/service implemented following BoltSync naming and shared pagination conventions
- [ ] DTO validation (`class-validator`) and Swagger decorators (`@ApiOperation`, `@ApiProperty`) added
- [ ] `npm run lint` and `npm run build` pass cleanly
- [ ] Verified in Swagger UI (`/api`)
