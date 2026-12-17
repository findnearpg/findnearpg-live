import { expect, it, vi } from "vite-plus/test";
import { handleSiteRequest } from "../src/index.js";

const domain = "rajesh-tv-163ff7a3.workers.dev";

it("only enables the older API profile from the website binding on each portal", async () => {
	for (const role of ["tenant", "owner", "admin"] as const) {
		const { bindings } = env(role);
		const host = role === "tenant" ? "www" : role;
		const request = new Request(`https://${host}.${domain}/auth/sign-in?apiProfile=012`);
		const current = await handleSiteRequest(request, bindings);
		expect(await current.text()).not.toContain("data-api-profile");
		const legacy = await handleSiteRequest(request, { ...bindings, SITE_API_PROFILE: "012" });
		expect(await legacy.text()).toContain('data-api-profile="012"');
		expect(legacy.headers.get("x-robots-tag")).toBe("noindex, nofollow");
	}
});

it("keeps OAuth callbacks out of referrers, caches and public HTML", async () => {
	const { bindings } = env("owner");
	const response = await handleSiteRequest(new Request("https://owner." + domain + "/auth/sign-in?state=test&code=private-code"), bindings);
	expect(response.status).toBe(200);
	expect(response.headers.get("cache-control")).toBe("no-store");
	expect(response.headers.get("referrer-policy")).toBe("no-referrer");
	expect(await response.text()).not.toContain("private-code");
});

it("negotiates precompressed hashed JS and falls back safely when the variant is missing", async () => {
	const { bindings } = env();
	const path = "/_expo/static/js/web/entry-" + "a".repeat(32) + ".js";
	const request = (encoding: string) => new Request("https://www." + domain + path, {
		headers: { "accept-encoding": encoding },
	});
	let variant = true;
	bindings.ASSETS.fetch = async input => {
		if (new URL(input.url).pathname === path + ".br") {
			return variant ? new Response(new Uint8Array([11, 1, 128, 97, 98, 99, 3])) : new Response(null, { status: 404 });
		}
		return new Response("abc");
	};
	const encoded = await handleSiteRequest(request("gzip, br"), bindings);
	expect(encoded.headers.get("content-encoding")).toBe("br");
	expect(encoded.headers.get("vary")).toContain("Accept-Encoding");
	expect(encoded.headers.get("cache-control")).toContain("immutable");
	expect(encoded.headers.get("content-type")).toContain("javascript");
	expect((await encoded.arrayBuffer()).byteLength).toBe(7);
	for (const encoding of ["gzip", "br;q=0", "br"]) {
		if (encoding === "br") variant = false;
		const original = await handleSiteRequest(request(encoding), bindings);
		expect(original.headers.has("content-encoding")).toBe(false);
		expect(await original.text()).toBe("abc");
	}
});

function env(role: "tenant" | "owner" | "admin" = "tenant") {
	const requestedAssets: string[] = [];
	let forwardedRequest: Request | undefined;
	return {
		bindings: {
			ASSETS: {
				async fetch(request: Request) {
					requestedAssets.push(new URL(request.url).pathname);
					return new Response(
						'<!doctype html><html lang="en"><head><!--portal-meta--><title>old</title><!--/portal-meta--></head><body><div id="root"></div></body></html>',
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

it("never indexes workers.dev even when indexing is accidentally enabled", async () => {
	const state = env();
	state.bindings.INDEXING_ENABLED = "true";
	for (const path of ["/", "/search", "/robots.txt", "/sitemap.xml"]) {
		const response = await handleSiteRequest(new Request(`https://www.${domain}${path}`), state.bindings);
		expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		const body = await response.text();
		if (path === "/robots.txt") expect(body).toContain("Disallow: /");
		if (path === "/sitemap.xml") expect(response.status).toBe(404);
		if (path === "/" || path === "/search") expect(body).not.toContain('rel="canonical"');
	}
});

it("redirects HTTP once to the validated HTTPS authority while preserving path and query", async () => {
	const state = env();
	const response = await handleSiteRequest(new Request(`http://www.${domain}/search?city=Bengaluru&area=Whitefield`), state.bindings);
	expect(response.status).toBe(308);
	expect(response.headers.get("location")).toBe(`https://www.${domain}/search?city=Bengaluru&area=Whitefield`);
	expect(state.requestedAssets).toEqual([]);
});

it("returns a private recoverable error when the API binding throws, without retrying a write", async () => {
	const state = env();
	let attempts = 0;
	state.bindings.API.fetch = async () => { attempts++; throw new Error("private provider details"); };
	const response = await handleSiteRequest(new Request(`https://www.${domain}/api/bookings`, {
		method: "POST", body: "{}",
	}), state.bindings);
	expect(attempts).toBe(1);
	expect(response.status).toBe(503);
	expect(response.headers.get("cache-control")).toBe("no-store");
	expect(response.headers.get("retry-after")).toBeNull();
	expect(response.headers.get("content-security-policy")).not.toContain("unsafe-eval");
	const message = await response.text();
	expect(message).not.toContain("private provider details");
	expect(message).toContain("check its status");
	const read = await handleSiteRequest(new Request(`https://www.${domain}/api/health`), state.bindings);
	expect(read.status).toBe(503);
	expect(read.headers.get("retry-after")).toBe("60");
	expect(attempts).toBe(2);
});

it("limits opt-in HSTS to accepted HTTPS hosts and supports an explicit zero-age rollback", async () => {
	const site = publicTestSite();
	const url = "https://www.example.org/";
	expect((await handleSiteRequest(new Request(url), site)).headers.has("strict-transport-security")).toBe(false);
	for (const age of ["300", "0", "300; preload"]) {
		const bindings = { ...site, HSTS_MAX_AGE: age };
		const response = await handleSiteRequest(new Request(url), bindings);
		expect(response.headers.get("strict-transport-security")).toBe(age.includes(";") ? null : "max-age=" + age);
		for (const endpoint of ["http://www.example.org/", "https://admin.example.org/"]) {
			expect((await handleSiteRequest(new Request(endpoint), bindings)).headers.has("strict-transport-security")).toBe(false);
		}
	}
	const preview = await handleSiteRequest(new Request(`https://www.${domain}/`), { ...env().bindings, HSTS_MAX_AGE: "300" });
	expect(preview.headers.has("strict-transport-security")).toBe(false);
});

const id = "aaaaaaa1-0000-4000-8000-000000000001";
const listing = {
	id, status: "approved", title: "QA </script><b>room</b>", area: "Locality", city: "City",
	availableBeds: 1, minRent: 8000, photos: [], amenities: ["WiFi"], isDemo: false,
	moderationNote: "private moderation", owner: { contactPhone: "private contact" },
};
function publicTestSite() {
	const state = env();
	state.bindings.INDEXING_ENABLED = "true";
	state.bindings.WEB_DOMAIN = "example.org";
	return state.bindings;
}

it("serves guest search without an app boot and preserves typed actions and the session boundary", async () => {
	const bindings = publicTestSite();
	bindings.ASSETS.fetch = async () => new Response(
		'<html lang="en"><head></head><body><div id="root"></div><script src="/_expo/static/js/web/entry.js" defer></script></body></html>',
	);
	bindings.API.fetch = async () => Response.json({ items: [listing], total: 1, hasMore: false });
	const url = 'https://www.example.org/search?area=%22%3E%3Cimg%20src=x%3E&sharing=2&gender=girls';
	const response = await handleSiteRequest(new Request(url), bindings);
	const page = await response.text();
	expect(page).toContain('value="&quot;&gt;&lt;img src=x&gt;"');
	expect(page).toContain('value="girls" selected');
	expect(page).toContain('name="sharing" value="2"');
	expect(page).not.toMatch(/<img src=x|_expo|initial-search|discovery\.js/);
	expect(response.headers.get("cache-control")).toBe("no-store");
	for (const request of [
		new Request(url + "&interactive=filters"),
		new Request(url, { headers: { cookie: "other=x; __Host-fnpg_tenant=present" } }),
	]) {
		const app = await (await handleSiteRequest(request, bindings)).text();
		expect(app).toContain("/_expo/");
		expect(app).toContain('id="initial-search"');
	}
});

it("allows a cold start, then cancels a stalled public read without replay", async () => {
	vi.useFakeTimers();
	try {
		const bindings = publicTestSite();
		let calls = 0;
		let cancelled = false;
		bindings.API.fetch = request => new Promise<Response>((_, reject) => {
			calls++;
			request.signal.addEventListener("abort", () => {
				cancelled = true;
				reject(new Error("cancelled"));
			}, { once: true });
		});
		const result = handleSiteRequest(new Request("https://www.example.org/search"), bindings);
		await vi.advanceTimersByTimeAsync(11000);
		expect(calls).toBe(1);
		expect(cancelled).toBe(false);
		await vi.advanceTimersByTimeAsync(1000);
		const response = await result;
		expect(cancelled).toBe(true);
		expect(response.status).toBe(503);
		expect(response.headers.get("retry-after")).toBe("30");
		expect(calls).toBe(1);
	} finally {
		vi.useRealTimers();
	}
});

it("treats an inconsistent empty first page as an outage", async () => {
	const bindings = publicTestSite();
	bindings.API.fetch = async () => Response.json({ items: [], total: 2, hasMore: true });
	const response = await handleSiteRequest(new Request("https://www.example.org/search"), bindings);
	expect(response.status).toBe(503);
	expect(await response.text()).not.toContain("No matching PGs");
});

it("uses an anonymous, escaped first page and keeps private fields out of the HTML and search data", async () => {
	const bindings = publicTestSite();
	let lookup: Request | undefined;
	bindings.API.fetch = async request => {
		lookup = request;
		return Response.json({ items: [listing], total: 1, hasMore: false });
	};
	const response = await handleSiteRequest(new Request("https://www.example.org/search?area=City&private=omit", {
		headers: { cookie: "private", authorization: "private" },
	}), bindings);
	expect(lookup?.url).toBe("https://www.example.org/api/search?city=Bengaluru&area=City&page=1&pageSize=10");
	expect(lookup?.headers.has("cookie")).toBe(false);
	expect(lookup?.headers.has("authorization")).toBe(false);
	const body = await response.text();
	expect(body).toContain('href="/listing/' + id + '"');
	expect(body).toContain('id="initial-search"');
	expect(body).not.toMatch(/private contact|private moderation|<b>room/);
	expect(response.headers.get("cache-control")).toBe("no-store");
	expect(response.headers.get("x-robots-tag")).toContain("noindex");
});

it("only publishes canonical metadata for eligible detail pages, including on HEAD", async () => {
	const bindings = publicTestSite();
	const url = "https://www.example.org/listing/" + id;
	for (const isDemo of [true, false]) {
		bindings.API.fetch = async () => Response.json({ listing: { ...listing, isDemo } });
		const response = await handleSiteRequest(new Request(url), bindings);
		const body = await response.text();
		expect(body).toContain("₹8,000");
		expect(body).not.toMatch(/private contact|private moderation|<b>room/);
		expect(body.includes('rel="canonical"')).toBe(!isDemo);
		expect(body.includes("BreadcrumbList")).toBe(!isDemo);
		const head = await handleSiteRequest(new Request(url, { method: "HEAD" }), bindings);
		expect(head.headers.has("x-robots-tag")).toBe(isDemo);
		expect(await head.text()).toBe("");
	}
	bindings.API.fetch = async () => Response.json({ listing: { ...listing, status: "draft" } });
	const invalid = await handleSiteRequest(new Request(url), bindings);
	expect(invalid.status).toBe(503);
	expect(await invalid.text()).not.toContain("₹8,000");
	bindings.API.fetch = async () => new Response(null, { status: 404 });
	expect((await handleSiteRequest(new Request(url), bindings)).status).toBe(404);
});

it("uses public room facts and an authorized cover for social sharing", async () => {
	const bindings = publicTestSite();
	const photo = "/files/" + id + "/" + id + ".jpg";
	const room = { monthlyRent: 8000, deposit: 15000, sharing: 2, availableBeds: 1 };
	const url = "https://www.example.org/listing/" + id;
	bindings.API.fetch = async () => Response.json({ listing: {
		...listing, foodPolicy: "veg", photos: [{ url: photo, alt: "Room" }], rooms: [room],
	} });
	const html = await (await handleSiteRequest(new Request(url), bindings)).text();
	expect(html).toContain("₹15,000 deposit");
	expect(html).toContain("Vegetarian");
	expect(html).toContain("2 sharing");
	expect(html).toContain('property="og:image" content="https://www.example.org/api' + photo + '?w=960&amp;f=jpeg');
	expect(html).not.toContain("private contact");
});

it("includes eligible listing links and splits the sitemap when inventory grows", async () => {
	const bindings = publicTestSite();
	const root = "https://www.example.org/";
	const read = async (path: string) => (await handleSiteRequest(new Request(root + path), bindings)).text();
	bindings.API.fetch = async () => Response.json({ ids: [id], pages: 1 });
	expect(await read("sitemap.xml")).toContain(root + "listing/" + id);
	bindings.API.fetch = async () => Response.json({ ids: [id], pages: 2, hasDefaultResults: true });
	expect(await read("sitemap.xml")).toContain(root + "listings-2.xml");
	expect(await read("pages.xml")).toContain(root + "search");
	expect(await read("listings-2.xml")).toContain(root + "listing/" + id);
	bindings.API.fetch = async () => Response.json({ ids: [], pages: 0, hasDefaultResults: false });
	expect(await read("sitemap.xml")).not.toContain(root + "search");
	expect(await read("pages.xml")).not.toContain(root + "search");
});

it("indexes the default search only when it contains real published results", async () => {
	const bindings = publicTestSite();
	for (const items of [[], [{ ...listing, isDemo: true }], [listing]]) {
		bindings.API.fetch = async () => Response.json({ items, total: items.length, hasMore: false });
		const response = await handleSiteRequest(new Request("https://www.example.org/search"), bindings);
		const allowed = items[0]?.isDemo === false;
		expect(response.headers.has("x-robots-tag")).toBe(!allowed);
		expect((await response.text()).includes('rel="canonical"')).toBe(allowed);
	}
});

it("serves one responsive cover for a single result and fails closed on invalid image paths", async () => {
	const bindings = publicTestSite();
	const url = "https://www.example.org/search";
	const serve = (path: string) => {
		const photos = [{ url: path, alt: 'Photo "caption"' }];
		bindings.API.fetch = async () => Response.json({ items: [{ ...listing, photos }], total: 1, hasMore: false });
		return handleSiteRequest(new Request(url), bindings);
	};
	const page = await (await serve("/files/" + id + "/" + id + ".jpg")).text();
	expect(page).toContain('media="(min-width:740px)"');
	expect(page).toContain('?w=960&amp;f=webp');
	expect(page).toContain('?w=640&amp;f=webp');
	expect(page).toContain('alt="Photo &quot;caption&quot;"');
	expect((await serve("//outside.invalid/photo")).status).toBe(503);
});
