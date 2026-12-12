# Contributing to DevSync

Thank you for your interest in contributing to **DevSync**!

## Development Workflow

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Copy `.env.example` to `.env` and start PostgreSQL:
   ```bash
   docker compose up -d
   npx prisma generate
   npm run db:push
   ```
3. Make sure your changes pass all quality checks before opening a Pull Request:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

## Coding Standards

- Enforce organization isolation (`organizationId`) and `requireApiAuth()` permission checks on every new API route.
- Validate all request payloads with Zod schemas.
- Never commit `.env`, API tokens, or local database directories.
