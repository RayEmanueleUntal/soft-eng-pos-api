## Summary

<!-- Briefly describe what this PR accomplishes and why it is needed. -->

## Related Issue

<!-- Link the corresponding issue (e.g., Closes #12). -->

Closes #

## Type of Change

- [ ] `feat`: New feature, endpoint, or module
- [ ] `fix`: Bug fix or runtime error resolution
- [ ] `refactor`: Code restructuring (e.g., shared pagination, service naming standardization)
- [ ] `chore`: CI/CD, dependencies, configuration, or tooling
- [ ] `docs`: Documentation or Swagger annotation updates

## Database & Environment Checklist

- [ ] No changes to `prisma/schema.prisma` or `.env`
- [ ] Added a **new** Prisma migration (`npx prisma migrate dev`) without editing existing migration files
- [ ] Verified seed scripts (`npx prisma db seed` and `npx prisma db seed -- --csv`) if seed data was touched
- [ ] Updated `.env.example` and `README.md` for any new environment variables

## Verification & Quality Checklist

- [ ] `npm run lint` passes with zero errors
- [ ] `npm run build` compiles cleanly
- [ ] Standardized service methods (`create`, `findAll`, `findOne`, `update`, `remove`) and shared pagination DTOs used where applicable
- [ ] Soft deletion (`deletedAt` / `isActive`) preserved for records with historical relations
- [ ] Manually verified all new/updated endpoints via Swagger (`http://localhost:3001/api`) or Postman
