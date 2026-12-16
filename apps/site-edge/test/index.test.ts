import { expect, it } from "vite-plus/test";
import { handleSiteRequest } from "../src/index.js";

const domain = "rajesh-tv-163ff7a3.workers.dev";

function env(role: "tenant" | "owner" | "admin" = "tenant") {
	const requestedAssets: string[] = [];
	let forwardedRequest: Request | undefined;
	return {
		bindings: {
			ASSETS: {
				async fetch(request: Request) {
					requestedAssets.push(new URL(request.url).pathname);
					return new Response(
						'<!doctype html><html lang="en"><head><!--portal-meta--><title>old</title><!--/portal-meta--></head><body>site</body></html>',
						{ headers: { "content-type": "text/html; charset=utf-8" } },
					);
				},
			},
			API: {
				async fetch(request: Request) {
					forwardedRequest = request;
					return Response.json({ code: "service_unavailable" }, { status: 503 });
				},
			},
			SITE_ROLE: role,
			WEB_DOMAIN: domain,
			INDEXING_ENABLED: "false",
		},
		requestedAssets,
		get forwardedRequest() {
			return forwardedRequest;
		},
	};
}

it("serves the renter shell on the workers.dev host and disables indexing before domain setup", async () => {
	const state = env();
	const response = await handleSiteRequest(new Request(`https://www.${domain}/`), state.bindings);
	const html = await response.text();

	expect(response.status).toBe(200);
	expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
	expect(html).toContain('data-indexing="off"');
	expect(html).toContain("noindex,nofollow");
	expect(html).not.toContain("canonical");
	expect(state.requestedAssets).toEqual(["/"]);
});

it("serves owner and admin shells through Cloudflare's canonical HTML paths", async () => {
	for (const role of ["owner", "admin"] as const) {
		const state = env(role);
		const response = await handleSiteRequest(new Request(`https://${role}.${domain}/`), state.bindings);

		expect(response.status).toBe(200);
		expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		expect(state.requestedAssets).toEqual([`/${role}`]);
	}
});

it("proxies API calls with the site host and origin while stripping forwarding headers", async () => {
	const state = env();
	const response = await handleSiteRequest(new Request(`https://www.${domain}/api/health`, {
		headers: {
			origin: `https://www.${domain}`,
			"x-forwarded-host": "attacker.example",
			forwarded: "host=attacker.example",
		},
	}), state.bindings);

	expect(response.status).toBe(503);
	expect(state.forwardedRequest && new URL(state.forwardedRequest.url).host).toBe(`www.${domain}`);
	expect(state.forwardedRequest?.headers.get("origin")).toBe(`https://www.${domain}`);
	expect(state.forwardedRequest?.headers.has("x-forwarded-host")).toBe(false);
	expect(state.forwardedRequest?.headers.has("forwarded")).toBe(false);
});

it("keeps the renter host from reaching the owner portal", async () => {
	const response = await handleSiteRequest(new Request(`https://www.${domain}/owner`), env().bindings);

	expect(response.status).toBe(302);
	expect(response.headers.get("location")).toBe("/");
	expect(response.headers.get("cache-control")).toBe("no-store");
});

it("returns a noindex 404 with a home link for the current portal", async () => {
	const state = env("owner");
	const url = `https://owner.${domain}/missing-page`;
	const response = await handleSiteRequest(new Request(url), state.bindings);
	expect(response.status).toBe(404);
	expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
	const html = await response.text();
	expect(html).toContain('<meta name="viewport"');
	expect(html).toContain('<a href="/owner">Return to homepage</a>');
	expect(state.requestedAssets).toEqual([]);
	const head = await handleSiteRequest(new Request(url, { method: "HEAD" }), state.bindings);
	expect(head.status).toBe(404);
	expect(await head.text()).toBe("");
});

it("rejects a portal host that does not match this worker role", async () => {
	const response = await handleSiteRequest(new Request(`https://owner.${domain}/`), env("tenant").bindings);

	expect(response.status).toBe(421);
	expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
});
