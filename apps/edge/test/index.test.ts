import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";
import { resolveMailSettings } from "../../api/src/mail-settings.js";
import { databaseGate } from "../src/database-gate.js";

it("keeps concurrent database verification request-scoped and caches only completed success", async () => {
	const gate = databaseGate();
	let checks = 0;
	const fail = async () => { checks++; throw new Error("Rejected"); };
	await expect(gate(fail)).rejects.toThrow("Rejected");
	const pending = Promise.withResolvers<void>();
	const first = gate(() => pending.promise);
	const second = gate(async () => { checks++; });
	expect(checks).toBe(2);
	pending.reject(new Error("Cancelled"));
	await expect(first).rejects.toThrow("Cancelled");
	await second;
	await gate(fail);
	expect(checks).toBe(2);
});

it("fails closed until the required database and auth secrets are configured", async () => {
	const response = await exports.default.fetch("https://example.com/");
	expect(response.status).toBe(503);
	expect(response.headers.get("cache-control")).toBe("no-store");
	expect(response.headers.get("retry-after")).toBe("60");
	expect(await response.json()).toMatchObject({ code: "service_unavailable" });
	const write = await exports.default.fetch("https://example.com/api/bookings", { method: "POST" });
	expect(write.status).toBe(503);
	expect(write.headers.get("retry-after")).toBeNull();
	expect(await write.text()).toContain("check its status");
});

it("uses implicit TLS for Google SMTP and preserves explicit transport URLs", () => {
	const emailUser = "findnearpg.test+mailer@gmail.com";
	const emailPassword = "dummy:@/#%password";
	const mailFrom = "Previous sender <old@example.test>";
	const gmail = resolveMailSettings({ emailUser, emailPassword, mailFrom });
	const connection = new URL(gmail.smtpUrl);

	expect(gmail.mailFrom).toBe(`FindNearPG <${emailUser}>`);
	expect(connection.protocol).toBe("smtps:");
	expect(connection.hostname).toBe("smtp.gmail.com");
	expect(connection.port).toBe("465");
	expect(decodeURIComponent(connection.username)).toBe(emailUser);
	expect(decodeURIComponent(connection.password)).toBe(emailPassword);
	const smtpUrl = "smtp://mail.example.org:587";
	expect(resolveMailSettings({ smtpUrl, emailUser, emailPassword, mailFrom }))
		.toEqual({ smtpUrl, mailFrom });
});

it("rejects a partial Google SMTP credential pair without including secret values", () => {
	expect(() => resolveMailSettings({ emailUser: "findnearpg.test@gmail.com" }))
		.toThrow("Google SMTP requires both EMAIL_USER and EMAIL_PASSWORD.");
});
