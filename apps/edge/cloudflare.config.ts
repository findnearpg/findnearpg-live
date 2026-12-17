import { bindings, defineConfig, triggers } from "cf/config";
import process from "node:process";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const databaseId = process.env.FINDNEARPG_D1_ID?.trim();
if (!databaseId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(databaseId)) {
	throw new Error("Set FINDNEARPG_D1_ID to the findnearpg D1 database UUID.");
}
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();

export default defineConfig({
	worker: {
		name: "findnearpg-api",
		compatibilityDate: "2026-12-15",
		entrypoint,
		env: {
			APP_ENV: bindings.text("production"),
			MAIL_FROM: bindings.text(process.env.MAIL_FROM?.trim() ?? ""),
			CORS_ORIGINS: bindings.text(
				"https://www.rajesh-tv-163ff7a3.workers.dev,https://owner.rajesh-tv-163ff7a3.workers.dev,https://admin.rajesh-tv-163ff7a3.workers.dev",
			),
			PUBLIC_API_URL: bindings.text(""),
			WEB_DOMAIN: bindings.text("rajesh-tv-163ff7a3.workers.dev"),
			DB: bindings.d1({ name: "findnearpg", id: databaseId }),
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
