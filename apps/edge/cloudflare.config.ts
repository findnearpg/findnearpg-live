import { bindings, defineConfig, triggers } from "cf/config";
import process from "node:process";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

function requiredHyperdriveId(name: string): string {
	const id = process.env[name]?.trim();
	if (!id || !/^[0-9a-f]{32}$/.test(id)) throw new Error(`Set ${name} to the Cloudflare Hyperdrive configuration ID.`);
	return id;
}

const adminId = requiredHyperdriveId("FINDNEARPG_ADMIN_HYPERDRIVE_ID");
const runtimeId = requiredHyperdriveId("FINDNEARPG_RUNTIME_HYPERDRIVE_ID");
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
if (adminId === runtimeId) throw new Error("Use separate admin and runtime Hyperdrive configurations.");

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
			ADMIN_DB: bindings.hyperdrive({ id: adminId }),
			RUNTIME_DB: bindings.hyperdrive({ id: runtimeId }),
			AUTH_SECRET: bindings.secret(),
			...(googleClientId && {
				GOOGLE_CLIENT_ID: bindings.text(googleClientId),
				GOOGLE_CLIENT_SECRET: bindings.secret(),
			}),
			EMAIL_USER: bindings.secret(),
			EMAIL_PASSWORD: bindings.secret(),
			PHOTOS: bindings.r2({ name: "findnearpg-prod-uploads" }),
			IMAGES: bindings.images(),
		},
		workersDev: true,
		triggers: [triggers.scheduled({ schedule: "* * * * *" })],
		observability: { enabled: true, redactQueryString: true },
	},
});
