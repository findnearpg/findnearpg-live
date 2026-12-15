import { bindings, defineConfig, triggers } from "cf/config";
import process from "node:process";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

function requiredHyperdriveId(name: string): string {
	const id = process.env[name]?.trim();
	if (!id) throw new Error(`Set ${name} to the Cloudflare Hyperdrive configuration ID.`);
	return id;
}

export default defineConfig({
	worker: {
		name: "findnearpg-api",
		compatibilityDate: "2026-12-15",
		entrypoint,
		env: {
			APP_ENV: bindings.text("production"),
			DATABASE_SCHEMA: bindings.text("findnearpg"),
			MAIL_FROM: bindings.text(process.env.MAIL_FROM?.trim() ?? ""),
			CORS_ORIGINS: bindings.text(
				"https://www.rajesh-tv-163ff7a3.workers.dev,https://owner.rajesh-tv-163ff7a3.workers.dev,https://admin.rajesh-tv-163ff7a3.workers.dev",
			),
			PUBLIC_API_URL: bindings.text(""),
			WEB_DOMAIN: bindings.text("rajesh-tv-163ff7a3.workers.dev"),
			// Separate Hyperdrive configs keep privileged checks and runtime queries
			// on their own PostgreSQL logins. IDs are non-secret build settings.
			ADMIN_DB: bindings.hyperdrive({ id: requiredHyperdriveId("FINDNEARPG_ADMIN_HYPERDRIVE_ID") }),
			RUNTIME_DB: bindings.hyperdrive({ id: requiredHyperdriveId("FINDNEARPG_RUNTIME_HYPERDRIVE_ID") }),
			// SMTP_URL or EMAIL_USER and EMAIL_PASSWORD are Worker secrets.
			// The API derives a Google SMTP URL only when SMTP_URL is not provided.
			PHOTOS: bindings.r2({ name: "findnearpg-prod-uploads" }),
			IMAGES: bindings.images(),
		},
		workersDev: true,
		triggers: [triggers.scheduled({ schedule: "* * * * *" })],
		observability: { enabled: true, redactQueryString: true },
	},
});
