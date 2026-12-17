import { env } from "cloudflare:workers";
import { applyD1Migrations, type D1Migration } from "cloudflare:test";
import { expect, it } from "vite-plus/test";
import { batch, guard, query, statement, verifyDatabaseBoundaries, withRequestDatabase } from "../../api/src/db.js";
import { d1Driver } from "../src/d1.js";

declare global {
	namespace Cloudflare {
		interface Env {
			TEST_MIGRATIONS: D1Migration[];
		}
	}
}

it("verifies the Worker D1 binding, ordered parameters, guards and rollback", async () => {
	await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
	await withRequestDatabase(d1Driver(env.DB), async () => {
		await verifyDatabaseBoundaries();
		const plans = await query("select entitlements, is_purchasable from plan_definitions order by sort_order");
		expect(plans.rowCount).toBe(3);
		expect(plans.rows[0]).toMatchObject({ is_purchasable: false, entitlements: expect.any(Array) });
		await batch([
			statement("insert into app_users(email,role,full_name) values (?2,'owner',?1)", ["Owner", "one@example.test"]),
			guard("changes() = 1"),
		]);
		await expect(batch([
			statement("update app_users set full_name = 'Changed'"),
			statement("delete from app_users where role = 'tenant'"),
			guard("changes() = 1"),
		])).rejects.toMatchObject({ statusCode: 409 });
		expect((await query("select full_name from app_users")).rows).toEqual([{ full_name: "Owner" }]);
	});
});
