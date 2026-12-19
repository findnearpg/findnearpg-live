# Hosting reset status

As of 17 December 2026, the repository has no configured hosting provider. The former Cloudflare Worker adapters and deployment workflow have been removed. The connected Cloudflare account lists no Workers, Pages projects, Hyperdrive configs, D1 databases, KV namespaces or R2 buckets, so there were no live Cloudflare resources to delete.

The PostgreSQL data layer, migrations, row-level security and separate privileged/runtime database logins remain in place. Supabase-specific connection behavior and the old certificate have been removed. Add new PostgreSQL-compatible credentials through the server environment when the replacement database is ready.

Image metadata remains in PostgreSQL. The old local filesystem and Cloudflare R2/Images adapters have been removed. Upload, image-read and image-delete operations return service unavailable until a separate image provider is configured. Seed photographs remain test assets under `apps/api/db/seed-assets`; test runs use an isolated in-memory image store.

No production deployment or database write was performed. Existing database contents, local upload files, seed assets and historical release evidence were left untouched. No replacement hosting or image configuration has been added.

The replacement verification workflow does not read Cloudflare deployment credentials. GitHub repository Actions settings were not accessible from this checkout; if present, remove the old `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and the `FINDNEARPG_ADMIN_HYPERDRIVE_ID` and `FINDNEARPG_RUNTIME_HYPERDRIVE_ID` variables there.
