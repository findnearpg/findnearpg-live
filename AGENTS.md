# FindNearPG engineering standards

Apply these instructions to every change in this repository, including the renter, owner and administrator websites, native apps, shared packages, API, database tooling and deployment configuration.

## Before editing

1. Read the request and inspect the working tree, relevant implementation, dependencies, tests and existing operational evidence. Preserve the user's changes.
2. Identify the underlying problem, affected roles, data boundaries, dependencies and side effects. Reuse the current architecture and shared functionality. Maintain backward compatibility.
3. Explain the proposed changes and significant risks. If a requested approach weakens protection or breaks a workflow, explain why and choose a safer alternative.

## Implementation

- Keep changes focused. Follow the existing TypeScript, React Native, Expo, Fastify and PostgreSQL conventions. Use clear names, small reusable units, typed contracts, explicit failure handling and cancellation. Avoid unsafe casts, redundant state, duplicated logic and unnecessary dependencies. Remove unused code introduced by the change.
- Preserve features, real data and business rules. Never invent listings, users, ratings or testimonials. Keep test fixtures in isolated test environments. Do not ship placeholders or bypass validation.
- Reuse the FindNearPG logo, shared palette, typography, spacing, icons and UI components. Provide contextual skeletons, empty states, understandable validation, recoverable errors and confirmation of success. Make navigation and the selected account role clear.
- Apply WCAG 2.2 AA principles. Check keyboard operation, visible focus, accessible names, semantics, image descriptions, screen-reader announcements, contrast, text scaling, touch targets and reduced motion. Check phone, tablet and desktop widths for clipping and horizontal overflow.
- Bound API calls and manage cancellations. Avoid duplicate requests and automatic retries of ambiguous writes. Validate input on both sides and check response structures and status codes. Paginate growing collections and measure query or rendering costs before optimizing.
- Optimize images, fonts, static assets, route splitting and initial rendering. Check layout stability and Core Web Vitals when relevant. Provide route-specific titles, descriptions, canonical links, social metadata, crawler rules, sitemaps and correct HTTP statuses. Only publish structured data supported by real public content. Exclude private pages from indexing.

## Security and data boundaries

- Apply relevant OWASP guidance. Verify authentication, server-side authorization, role separation, origin checks, CORS, CSRF protection, rate limits, cookie settings and native session storage. Use parameterized SQL and safe output encoding. Keep upload checks, private file authorization and least-privilege database policies intact.
- Keep secrets and environment-specific values out of source, public variables, client builds, screenshots, test reports and logs. Use HTTPS for distributed builds and production. Keep development, staging and production separate. Never enable development diagnostics on hosted builds.
- Preserve schemas and relationships unless a migration is necessary. Plan migration recovery and verify the exact target. Never modify production data without explicit permission. Never reset a shared database. Check dependency advisories and review compatibility before updating dependencies.

## Verification and reporting

- Run applicable lint, TypeScript, unit, integration, API and regression checks and production-mode builds. Use the local-only database checks in the README. Run browser tests against a disposable seeded database and its own uploads directory. Check console errors, network failures, affected controls, loading, empty, failure, retry and success states. Include authentication, API and database connectivity. Inspect mobile output and test actual devices when available.
- Check environment and deployment configuration, signing identities, build artifacts and rollback options. Keep QA output separate from signed release evidence. Do not claim production readiness, security, accessibility compliance or a passing test without supporting verification. Preserve errors and warnings and report missing checks.
- Review the complete diff and maintain a changed-file record. Report the fixes, affected files, actual test results, unresolved issues and any manual steps. Never commit, push, publish, submit or deploy without explicit authorization. Never force-push or rewrite history without specific authorization.
