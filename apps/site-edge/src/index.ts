import type { UserRole } from "@findnearpg/shared";
import { discovery, renterHead } from "../../../packages/shared/src/portal-pages.mjs";
import { portalPage, publicPages, webPortals } from "../../../packages/shared/src/web-portals.mjs";

interface SiteEnv {
	API: { fetch(request: Request): Promise<Response> };
	ASSETS: { fetch(request: Request): Promise<Response> };
	SITE_ROLE: UserRole;
	WEB_DOMAIN: string;
	INDEXING_ENABLED: string;
}

const CONTENT_SECURITY_POLICY =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const STATIC_PREFIXES = ["/_expo/", "/assets/"];

function securityResponse(response: Response, noIndex: boolean): Response {
	const headers = new Headers(response.headers);
	headers.set("x-content-type-options", "nosniff");
	headers.set("referrer-policy", "strict-origin-when-cross-origin");
	headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
	if (noIndex) headers.set("x-robots-tag", "noindex, nofollow");
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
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

function unknownPage(): Response {
	return textResponse(
		'<!doctype html><html lang="en"><title>Page not found | FindNearPG</title><main><h1>Page not found</h1><a href="/">Return to FindNearPG</a></main></html>',
		404,
		"text/html; charset=utf-8",
	);
}

function invalidPath(): Response {
	return textResponse("Invalid path", 400);
}

export async function handleSiteRequest(request: Request, env: SiteEnv): Promise<Response> {
	const url = new URL(request.url);
	const sites = webPortals(false, 0, env.WEB_DOMAIN);
	const site = sites.get(url.host.toLowerCase());
	if (!site || site.role !== env.SITE_ROLE) {
		return textResponse("Unknown site", 421);
	}
	const indexable = env.INDEXING_ENABLED === "true" && site.role === "tenant";

	if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
		const headers = new Headers(request.headers);
		headers.delete("x-forwarded-host");
		headers.delete("forwarded");
		const upstream = await env.API.fetch(new Request(request, { headers }));
		return securityResponse(upstream, true);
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
	const discoveryPage = discovery(route, site, indexable);
	if (discoveryPage) {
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
		return unknownPage();
	}

	const pagePath = site.role === "tenant" ? "/" : `/${site.role}`;
	const pageUrl = new URL(pagePath, url);
	const page = await env.ASSETS.fetch(new Request(pageUrl, request));
	if (!page.ok) return textResponse("Web build missing", 503);
	if (request.method === "HEAD" || site.role !== "tenant") {
		const headers = new Headers(page.headers);
		headers.set("cache-control", "no-cache");
		return securityResponse(new Response(request.method === "HEAD" ? null : page.body, {
			status: page.status,
			headers,
		}), !indexable || site.role !== "tenant");
	}

	const html = (await page.text())
		.replace("<html ", '<html data-indexing="off" ')
		.replace(/<!--renter-meta-->[\s\S]*?<!--\/renter-meta-->/, renterHead(route, site.origin, indexable));
	const headers = new Headers(page.headers);
	headers.delete("content-length");
	headers.delete("etag");
	headers.set("cache-control", "no-cache");
	return securityResponse(new Response(html, { status: page.status, headers }), !indexable || !publicPages.has(route));
}

export default {
	fetch(request: Request, env: SiteEnv): Promise<Response> {
		return handleSiteRequest(request, env);
	},
} satisfies ExportedHandler<SiteEnv>;
