import { bindings, defineConfig } from "cf/config";
import process from "node:process";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const workersDevDomain = "rajesh-tv-163ff7a3.workers.dev";
const apiProfile = process.env.SITE_API_PROFILE || "current";
if (apiProfile !== "current" && apiProfile !== "012") throw new Error("Unknown website API profile.");

export default defineConfig(({ mode }) => {
	const role = mode === "owner" || mode === "admin" ? mode : "tenant";
	return {
		worker: {
			name: role === "tenant" ? "www" : role,
			compatibilityDate: "2026-12-15",
			entrypoint,
			env: {
				API: bindings.worker({ worker: "findnearpg-api" }),
				ASSETS: bindings.assets(),
				SITE_ROLE: bindings.text(role),
				SITE_API_PROFILE: bindings.text(apiProfile),
				WEB_DOMAIN: bindings.text(workersDevDomain),
				INDEXING_ENABLED: bindings.text("false"),
				HSTS_MAX_AGE: bindings.text(""),
			},
			assets: { notFoundHandling: "none", runWorkerFirst: true },
			workersDev: true,
			observability: { enabled: true, redactQueryString: true },
		},
	};
});
