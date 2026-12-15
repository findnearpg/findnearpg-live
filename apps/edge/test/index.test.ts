import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";
import { resolveSmtpUrl } from "../src/smtp-url.js";

it("fails closed until the required database and auth secrets are configured", async () => {
	const response = await exports.default.fetch("https://example.com/");
	expect(response.status).toBe(503);
	expect(response.headers.get("cache-control")).toBe("no-store");
	expect(await response.json()).toMatchObject({ code: "service_unavailable" });
});

it("builds a TLS Google SMTP URL from the account secrets", () => {
	const emailUser = "findnearpg.test+mailer@gmail.com";
	const emailPassword = "dummy:@/#%password";
	const connection = new URL(resolveSmtpUrl({ emailUser, emailPassword })!);

	expect(connection.protocol).toBe("smtp:");
	expect(connection.hostname).toBe("smtp.gmail.com");
	expect(connection.port).toBe("587");
	expect(decodeURIComponent(connection.username)).toBe(emailUser);
	expect(decodeURIComponent(connection.password)).toBe(emailPassword);
});

it("rejects a partial Google SMTP credential pair without including secret values", () => {
	expect(() => resolveSmtpUrl({ emailUser: "findnearpg.test@gmail.com" }))
		.toThrow("Google SMTP requires both EMAIL_USER and EMAIL_PASSWORD.");
});
