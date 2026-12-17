import type { ListingDetail, ListingSummary } from "@findnearpg/shared";
import { searchForm } from "../../../packages/shared/src/public-shell.mjs";

type Api = { fetch(request: Request): Promise<Response> };
type Catalogue = { status: number; html: string; detail?: ListingSummary; initial?: string; publicResults?: boolean };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const filters = ["cell", "radius", "city", "area", "gender", "sharing", "food", "amenities", "available", "maxRent", "sort"];
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

async function readPublic<T>(api: Api, request: Request, path: string) {
	// Start with fresh headers. Credentials and browser-provided forwarding headers
	// must never reach the catalogue lookup.
	const headers = new Headers({ accept: "application/json" });
	const ip = request.headers.get("cf-connecting-ip");
	if (ip) headers.set("cf-connecting-ip", ip);
	const controller = new AbortController();
	const abort = () => controller.abort();
	// Include cold database verification within the 30 s site proxy budget.
	const timer = setTimeout(abort, 12000);
	request.signal.addEventListener("abort", abort, { once: true });
	try {
		if (request.signal.aborted) throw new Error("Request cancelled");
		const response = await api.fetch(new Request(new URL(path, request.url), {
			headers, redirect: "manual", signal: controller.signal,
		}));
		if (!response.ok) {
			await response.body?.cancel();
			return { status: response.status, data: undefined };
		}
		// Retain the cancellation deadline until the stream is consumed.
		return { status: response.status, data: await response.json<T>() };
	} finally {
		clearTimeout(timer);
		request.signal.removeEventListener("abort", abort);
	}
}

function summary(row: ListingSummary): ListingSummary {
	if (!row || row.status !== "approved" || typeof row.isDemo !== "boolean" ||
		typeof row.id !== "string" || !uuid.test(row.id) ||
		![row.title, row.city, row.area].every(v => typeof v === "string" && !!v.trim()) ||
		!Number.isSafeInteger(row.minRent) || row.minRent < 0 || !Number.isSafeInteger(row.availableBeds) ||
		row.availableBeds < 0 || !Array.isArray(row.amenities) || !row.amenities.every(v => typeof v === "string") ||
		!Array.isArray(row.photos)) throw new Error("Invalid public listing");
	const { id, title, city, area, genderPolicy, foodPolicy, amenities, minRent, availableBeds,
		openRooms, rating, reviewCount, isDemo } = row;
	const photos = row.photos.slice(0, 1).map(({ id: photoId, url, alt, isCover }) => {
		if (typeof url !== "string" || !url.startsWith("/files/" + id + "/") ||
			!/^\/files\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/.test(url)) throw new Error("Invalid photo");
		return { id: photoId, url, alt, isCover };
	});
	return { id, title, city, area, genderPolicy, foodPolicy, amenities, minRent, availableBeds,
		openRooms, rating, reviewCount, isDemo, status: "approved", moderationNote: null, photos };
}

function roomInformation(listing: ListingDetail) {
	const meals = { veg: "Vegetarian", nonveg: "Non-vegetarian", both: "Vegetarian and non-vegetarian", none: "No meals" };
	const food = Object.hasOwn(meals, listing.foodPolicy) ? "<p>Meals · " + meals[listing.foodPolicy] + "</p>" : "";
	if (!Array.isArray(listing.rooms) || listing.rooms.length === 0) return food;
	const rows = listing.rooms.map(room => {
		if (![room.sharing, room.monthlyRent, room.deposit, room.availableBeds].every(Number.isSafeInteger) ||
			room.sharing < 1 || room.monthlyRent <= 0 || room.deposit < 0 || room.availableBeds < 0) {
			throw new Error("Invalid room information");
		}
		return "<li>" + (room.sharing === 1 ? "Single room" : room.sharing + " sharing") +
			" · ₹" + room.monthlyRent.toLocaleString("en-IN") + " per month · ₹" +
			room.deposit.toLocaleString("en-IN") + " deposit · " +
			(room.availableBeds ? room.availableBeds + " beds available" : "Full") + "</li>";
	});
	return food + "<h2>Room options</h2><ul>" + rows.join("") + "</ul>";
}

function card(item: ListingSummary, detail: boolean, first: boolean, single: boolean, rooms: string) {
	const title = escape(item.title);
	const photo = item.photos[0];
	const width = detail ? 960 : 640;
	const wide = single && !detail && photo
		? `<source media="(min-width:740px)" srcset="/api${photo.url}?w=960&amp;f=webp">` : "";
	const image = photo ? `<picture>${wide}<img width="640" height="413" src="/api${photo.url}?w=${width}&amp;f=webp"
		alt="${escape(photo.alt || item.title)}" ${first ? 'fetchpriority="high"' : 'loading="lazy"'}></picture>` : "";
	const place = new URLSearchParams({ city: item.city, area: item.area });
	const facts = `<p>${item.isDemo ? "<strong>Demo listing</strong> · " : ""}<a href="/search?${escape(place.toString())}">${escape(item.area)}, ${escape(item.city)}</a></p>
		<p>From ₹${item.minRent.toLocaleString("en-IN")} per month · ${item.availableBeds ? item.availableBeds + " beds free" : "Currently full"}</p>`;
	if (!detail) return `<article>${image}<h2><a href="/listing/${item.id}">${title}</a></h2>${facts}</article>`;
	return `<div class="catalogue-detail">${image}<article><h1>${title}</h1>${facts}
		<a class="pg-primary" href="?interactive=visit">Request a visit</a>
		<a href="?interactive=details">Photos, reviews, saving and owner contact</a>${rooms}
		${item.amenities.length ? "<h2>Amenities</h2><p>" + item.amenities.map(escape).join(" · ") + "</p>" : ""}
		<p>Check rent, deposit and the visit date with the owner. No payment is required to request a visit.</p>
		<a href="/search">Compare other PGs</a></article></div>`;
}

export async function catalogue(api: Api, request: Request, route: string): Promise<Catalogue | undefined> {
	const detail = route.startsWith("/listing/");
	if (!detail && route !== "/search") return;
	const id = route.slice("/listing/".length);
	if (detail && !uuid.test(id)) return { status: 404, html: "" };
	const url = new URL(request.url);
	const query = new URLSearchParams();
	if (!detail) {
		if (url.search.length > 2401) return;
		for (const key of filters) {
			const value = url.searchParams.get(key) ?? (key === "city" ? "Bengaluru" : "");
			if (url.searchParams.getAll(key).length > 1) return;
			if (value.trim()) query.set(key, value.trim());
		}
		query.set("page", "1");
		query.set("pageSize", "10");
	}
	try {
		const res = await readPublic<{ listing: ListingDetail; items: ListingSummary[]; total: number; hasMore: boolean }>(
			api, request, detail ? "/api/listings/" + id : "/api/search?" + query);
		if (detail && res.status === 404) return { status: 404, html: "" };
		if (!detail && res.status === 400) return;
		const result = res.data;
		if (!result) throw new Error("Catalogue unavailable");
		const items = detail ? [summary(result.listing)] : result.items.map(summary);
		if (detail && items[0].id !== id) throw new Error("Listing mismatch");
		if (!detail && (!Number.isSafeInteger(result.total) || items.length !== Math.min(result.total, 10) ||
			result.hasMore !== (result.total > items.length))) throw new Error("Invalid search");
		const location = [query.get("area"), query.get("city")].filter(Boolean).join(", ") || "all cities";
		const crumbs = '<a href="/">Home</a> / ' + (detail ? '<a href="/search">Search PGs</a> / ' + escape(items[0].title) : "Search PGs");
		const heading = detail ? "" : `<h1>PGs in ${escape(location)}</h1><p>${result.total} results · Monthly rents exclude the deposit.</p>`;
		const rooms = detail ? roomInformation(result.listing) : "";
		const cards = items.map((item, i) => card(item, detail, i === 0, items.length === 1, rooms)).join("");
		const advanced = new URLSearchParams(query);
		advanced.delete("page");
		advanced.delete("pageSize");
		if (!advanced.has("city")) advanced.set("city", "");
		advanced.set("interactive", "search");
		const controls = detail ? "" : searchForm(query) +
			'<div class="pg-links"><a href="/search">Reset search</a><a href="?' +
			escape(advanced.toString()) + '">Save search and change view</a></div>';
		const html = `<div class="public-shell catalogue"><main><nav aria-label="Breadcrumb">${crumbs}</nav>${controls}${heading}
			<div class="${detail ? "" : "catalogue-grid"}">${cards || '<p>No matching PGs. <a href="/search?city=">Browse all cities</a></p>'}</div>
			${!detail && result.hasMore ? '<a href="?' + escape(advanced.toString()) + '">Show more results</a>' : ''}
			<nav class="pg-links" aria-label="Renter links"><a href="/saved">Saved PGs</a><a href="/bookings">Visit requests</a>
			<a href="/account">My account</a><a href="/support">Help and support</a></nav></main></div>`;
		const initial = detail ? undefined : JSON.stringify({ query: query.toString(), items,
			total: result.total, hasMore: result.hasMore, page: 1, pageSize: 10 }).replaceAll("<", "\\u003c");
		return { status: 200, html, initial, detail: detail ? items[0] : undefined,
			publicResults: items.length > 0 && items.every(item => !item.isDemo) };
	} catch {
		return { status: 503, html: '<main class="public-shell"><h1>PG information is temporarily unavailable</h1><a href="/search">Try search again</a></main>' };
	}
}

export async function inventorySitemap(api: Api, request: Request, origin: string, page: number, base: string) {
	const response = await readPublic<{ ids: string[]; pages: number; hasDefaultResults: boolean }>(
		api, request, "/api/public/listing-ids?page=" + (page || 1));
	if (!response.data) throw new Error("Inventory unavailable");
	const { ids, pages, hasDefaultResults } = response.data;
	if (!Number.isInteger(pages) || pages < 0 || pages > 49999 || !Array.isArray(ids) ||
		ids.length > 1000 || ids.some(id => typeof id !== "string" || !uuid.test(id))) throw new Error("Invalid sitemap data");
	if (page > pages) return null;
	const publicMap = hasDefaultResults === true && pages > 0 ? base :
		base.replace("<url><loc>" + origin + "/search</loc></url>", "");
	if (new URL(request.url).pathname.replace(/\/+$/, "") === "/pages.xml") return publicMap;
	if (page === 0 && pages > 1) {
		const paths = ["/pages.xml", ...Array.from({ length: pages }, (_, i) => "/listings-" + (i + 1) + ".xml")];
		return '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
			paths.map(path => "<sitemap><loc>" + origin + path + "</loc></sitemap>").join("") + "</sitemapindex>";
	}
	const entries = ids.map(id => "<url><loc>" + origin + "/listing/" + id + "</loc></url>").join("");
	return page ? '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
		entries + "</urlset>" : publicMap.replace("</urlset>", entries + "</urlset>");
}
