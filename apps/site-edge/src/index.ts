import type { UserRole } from "@findnearpg/shared";
import { discovery, notFoundPage, portalHead } from "../../../packages/shared/src/portal-pages.mjs";
import { portalPage, publicPages, webPortals } from "../../../packages/shared/src/web-portals.mjs";
import { publicShell } from "../../../packages/shared/src/public-shell.mjs";
import { catalogue, inventorySitemap } from "./catalogue.ts";

interface SiteEnv {
	API: { fetch(request: Request): Promise<Response> };
	ASSETS: { fetch(request: Request): Promise<Response> };
	SITE_ROLE: UserRole;
	SITE_API_PROFILE?: string;
	WEB_DOMAIN: string;
	INDEXING_ENABLED: string;
	HSTS_MAX_AGE?: string;
}

const CONTENT_SECURITY_POLICY =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const STATIC_PREFIXES = ["/_expo/", "/assets/"];

function securityResponse(response: Response, noIndex: boolean, precompressed = false): Response {
	const headers = new Headers(response.headers);
	headers.set("x-content-type-options", "nosniff");
	if (headers.get("referrer-policy") !== "no-referrer") headers.set("referrer-policy", "strict-origin-when-cross-origin");
	headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
	if (noIndex) headers.set("x-robots-tag", "noindex, nofollow");
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
		encodeBody: precompressed ? "manual" : "automatic",
	});
}

async function scriptAsset(request: Request, assets: SiteEnv["ASSETS"], noIndex: boolean) {
	const client = request.cf?.clientAcceptEncoding;
	const encodings = typeof client === "string" ? client : request.headers.get("accept-encoding");
	// Only use the prebuilt file when the client explicitly accepts Brotli.
	// Pass ranges and weighted preferences through to normal asset negotiation.
	const useBrotli = !request.headers.has("range") &&
		encodings?.split(",").some(value => value.trim().toLowerCase() === "br");
	if (useBrotli) {
		const url = new URL(request.url);
		url.pathname += ".br";
		const asset = await assets.fetch(new Request(url, { method: request.method }));
		if (asset.status === 200 && !asset.headers.has("content-encoding")) {
			const headers = new Headers(asset.headers);
			headers.set("content-encoding", "br");
			headers.set("content-type", "text/javascript; charset=utf-8");
			headers.set("cache-control", "public, max-age=31536000, immutable");
			headers.append("vary", "Accept-Encoding");
			return securityResponse(new Response(asset.body, { headers, encodeBody: "manual" }), noIndex, true);
		}
		await asset.body?.cancel();
	}
	const asset = await assets.fetch(request);
	if (asset.status === 404) return textResponse("Missing asset", 404);
	const response = securityResponse(asset, noIndex);
	response.headers.append("vary", "Accept-Encoding");
	if (response.status === 200) response.headers.set("cache-control", "public, max-age=31536000, immutable");
	return response;
}

function textResponse(
	body: string,
	status: number,
	contentType = "text/plain; charset=utf-8",
	noIndex = true,
): Response {
	return securityResponse(new Response(body, {
		status,
		headers: { "content-type": contentType, "cache-control": "no-store" },
	}), noIndex);
}

function invalidPath(): Response {
	return textResponse("Invalid path", 400);
}

export async function handleSiteRequest(request: Request, env: SiteEnv): Promise<Response> {
	const response = await serveSite(request, env);
	// Start with five minutes only after the custom hostname and certificate
	// have been accepted. Never pin a preview, a sibling host or its children.
	const age = env.HSTS_MAX_AGE;
	if (age && ["0", "300", "86400", "31536000"].includes(age)) {
		const url = new URL(request.url);
		if (url.protocol === "https:" && !/(^|\.)workers\.dev$/i.test(url.hostname) &&
			webPortals(false, 0, env.WEB_DOMAIN).get(url.host.toLowerCase())?.role === env.SITE_ROLE) {
			response.headers.set("strict-transport-security", "max-age=" + age);
		}
	}
	return response;
}

async function serveSite(request: Request, env: SiteEnv): Promise<Response> {
	const url = new URL(request.url);
	const sites = webPortals(false, 0, env.WEB_DOMAIN);
	const site = sites.get(url.host.toLowerCase());
	if (!site || site.role !== env.SITE_ROLE) {
		return textResponse("Unknown site", 421);
	}
	if (url.protocol !== "https:") {
		return securityResponse(new Response(null, { status: 308, headers: {
			location: site.origin + url.pathname + url.search,
			"cache-control": "no-store",
		} }), true);
	}
	// Preview exclusion is an invariant, even if a deployment sets the flag incorrectly.
	const previewHost = url.hostname === "workers.dev" || url.hostname.endsWith(".workers.dev");
	const indexable = !previewHost && env.INDEXING_ENABLED === "true" && site.role === "tenant";

	if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
		const headers = new Headers(request.headers);
		headers.delete("x-forwarded-host");
		headers.delete("forwarded");
		try {
			const upstream = await env.API.fetch(new Request(request, {
				headers,
				signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
			}));
			return securityResponse(upstream, true);
		} catch {
			// Never retry an ambiguous write or expose provider errors to clients.
			const read = request.method === "GET" || request.method === "HEAD";
			const unavailable = new Headers({ "cache-control": "no-store" });
			if (read) unavailable.set("retry-after", "60");
			return securityResponse(Response.json({
				error: read ? "FindNearPG is temporarily unavailable. Please try again shortly."
					: "We could not confirm this change. Refresh to check its status before trying again.",
				code: "service_unavailable",
			}, { status: 503, headers: unavailable }), true);
		}
	}

	if (!["GET", "HEAD"].includes(request.method)) {
		return securityResponse(new Response(null, { status: 405, headers: { allow: "GET, HEAD" } }), true);
	}

	let decodedPath: string;
	try {
		decodedPath = decodeURIComponent(url.pathname);
	} catch {
		return invalidPath();
	}
	if (
		decodedPath.includes("\\") ||
		decodedPath.includes(":") ||
		decodedPath.includes("\0") ||
		decodedPath.split("/").includes("..")
	) {
		return invalidPath();
	}

	const route = decodedPath.replace(/\/+$/, "") || "/";
	const childMap = /^\/listings-([1-9]\d{0,4})\.xml$/.exec(route);
	const discoveryPage = discovery(indexable && (childMap || route === "/pages.xml") ? "/sitemap.xml" : route, site, indexable);
	if (discoveryPage) {
		if (indexable && (route === "/sitemap.xml" || route === "/pages.xml" || childMap)) {
			try {
				const body = await inventorySitemap(env.API, request, site.origin, Number(childMap?.[1] ?? 0), discoveryPage.body);
				if (!body) return textResponse("Not found", 404);
				return textResponse(body, 200, "application/xml; charset=utf-8", false);
			} catch {
				return textResponse("Sitemap temporarily unavailable", 503);
			}
		}
		return textResponse(
			discoveryPage.body,
			discoveryPage.status,
			discoveryPage.type + "; charset=utf-8",
			!indexable,
		);
	}

	if (decodedPath.startsWith("/downloads/") || /\.apk$/i.test(decodedPath)) {
		return textResponse("Download not found", 404);
	}

	const isStaticAsset =
		STATIC_PREFIXES.some((prefix) => decodedPath.startsWith(prefix)) || decodedPath === "/favicon.ico";
	if (isStaticAsset) {
		if (/^\/_expo\/static\/js\/web\/[\w-]+-[a-f0-9]{32}\.js$/.test(url.pathname)) {
			return scriptAsset(request, env.ASSETS, !indexable);
		}
		const asset = await env.ASSETS.fetch(request);
		if (asset.status === 404) return textResponse("Missing asset", 404);
		return securityResponse(asset, !indexable);
	}

	if (!portalPage(site.role, route)) {
		const belongsToOtherPortal = (["tenant", "owner", "admin"] as const).some((other) =>
			other !== site.role && portalPage(other, route),
		);
		if (belongsToOtherPortal) {
			return securityResponse(new Response(null, {
				status: 302,
				headers: { location: "/", "cache-control": "no-store" },
			}), true);
		}
		return textResponse(request.method === "HEAD" ? "" : notFoundPage(site.role), 404, "text/html; charset=utf-8");
	}

	const pagePath = site.role === "tenant" ? "/" : `/${site.role}`;
	const pageUrl = new URL(pagePath, url);
	const [page, content] = await Promise.all([
		env.ASSETS.fetch(new Request(pageUrl, { method: request.method })),
		site.role === "tenant" ? catalogue(env.API, request, route) : undefined,
	]);
	if (!page.ok) return textResponse("Web build missing", 503);
	if (content?.status === 404) return textResponse(request.method === "HEAD" ? "" : notFoundPage(site.role), 404, "text/html; charset=utf-8");
	const status = content?.status ?? page.status;
	const unavailableSearch = route === "/search" && !content?.publicResults;
	const interactive = url.searchParams.has("interactive");
	const noIndex = !indexable || status !== 200 || unavailableSearch || interactive || (content?.detail
		? content.detail.isDemo || !!url.search
		: !publicPages.has(route) || (route === "/search" && !!url.search));
	// A session always gets the account-aware app. Never share a guest document
	// across the cookie boundary or fall back to a partial shell for invalid input.
	const publicEntry = site.role === "tenant" && (route === "/" || route === "/support" ||
		route === "/account-deletion" || content?.status === 200);
	const guest = publicEntry && !interactive && !url.searchParams.has("cell") && !request.headers.has("authorization") &&
		!/(?:^|;\s*)(?:__Host-)?fnpg_tenant=/.test(request.headers.get("cookie") ?? "");
	const headers = new Headers({ "content-type": "text/html; charset=utf-8", "cache-control": content || publicEntry ? "no-store" : "no-cache" });
	if (route.startsWith("/auth/")) {
		headers.set("referrer-policy", "no-referrer");
		headers.set("cache-control", "no-store");
	}
	if (status === 503) headers.set("retry-after", "30");
	if (request.method === "HEAD") {
		return securityResponse(new Response(null, { status, headers }), noIndex);
	}

	// A website-only rollout can keep the existing API until its coordinated upgrade.
	const compatibility = env.SITE_API_PROFILE === "012" ? 'data-api-profile="012" ' : "";
	const html = publicShell(await page.text(), site.role, route, site.origin, guest)
		.replace(/<noscript>[\s\S]*?<\/noscript>/, fallback => content
			? "<noscript>Sign-in, saving and visit requests require JavaScript.</noscript>" : fallback)
		.replace("<html ", `<html ${compatibility}data-indexing="${indexable && status === 200 && !unavailableSearch ? "public" : "off"}" `)
		.replace(/<!--portal-meta-->[\s\S]*?<!--\/portal-meta-->/, () => portalHead(site.role, route, site.origin, !noIndex, url.searchParams.get("view"), url.search, content?.detail))
		.replace('<div id="root"></div>', () => '<div id="root">' + (content?.html ?? "") + "</div>" +
			(!guest && content?.initial ? '<script type="application/json" id="initial-search">' + content.initial + "</script>" : ""));
	return securityResponse(new Response(html, { status, headers }), noIndex);
}

export default {
	fetch(request: Request, env: SiteEnv): Promise<Response> {
		return handleSiteRequest(request, env);
	},
} satisfies ExportedHandler<SiteEnv>;
