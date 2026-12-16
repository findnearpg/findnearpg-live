# Hexagon discovery

## Using the feature

Owners can paste decimal latitude and longitude or capture a pin at the property when creating or editing a listing. Clearing the field removes the pin on save. A pin edit to an approved property returns it to review. Administrators should compare the submitted coordinates with the address in the listing preview. A pin is owner supplied and does not certify the property location.

In renter Search, select a city and choose **Explore map** or **Map** on a narrow screen. The north-up diagram projects occupied resolution 8 H3 cells. The numbered zone buttons provide the same actions as the polygons. The list includes unpinned properties until a spatial filter is applied. Zone statistics respect room filters and cover all matching properties before paging or spatial selection. Counts include matching properties. Rent is the median of their lowest matching rents. Bed totals and rent are hidden below three properties. The busiest 100 zones are shown, with locality filtering for larger sets.

Distance is measured from the chosen cell centre to the owner pin. It does not estimate driving or walking time. The selected cell ID and radius are search parameters and may appear in saved searches. Device GPS is not needed for renters. Public search excludes raw coordinates, but zone membership and repeated radius searches can reveal approximate location. Do not use this model for confidential addresses.

## Local rollout and recovery

Use the README disposable database procedure. Apply migration 012 with the matching API and catalog expectations. Keep the migration ledger and startup checks enabled. Existing pins default to null. Do not infer locations from locality centroids.

The migration uses a partial city and H3 index. When PostGIS is already provisioned in the extensions schema it also builds a GiST index. Check index build time and write locks on a representative staging copy before rollout. The restricted role must have schema usage and appropriate PostGIS execution rights to use that path. Otherwise keep PostGIS absent for the spherical SQL fallback. Never grant broad schema access to work around startup checks.

Before hosted rollout, verify the exact target, backup and restore procedure, moderation, grants, both distance paths, query plans and device permissions. If migration fails, the migration runner rolls back the transaction. After migration, recover the prior application and matching database snapshot together in a separate environment, reconcile subsequent writes and verify the security catalog before switching traffic. A client-only rollback can leave the new API and database in place.

## Changed files

- API and database — apps/api/package.json, package-lock.json, apps/api/db/migrations/012_discovery.sql, apps/api/db/security-expectations.json, apps/api/src/database-security.ts, apps/api/src/sql.ts, apps/api/src/routes/{owner,admin,listings}.ts and apps/api/test/api.test.ts.
- Contracts — packages/shared/src/index.ts.
- Clients — apps/mobile/src/{api.ts,search-state.tsx,PropertyPin.tsx}, apps/mobile/src/renter/{ZoneMap.tsx,Browsing.tsx,library.ts}, apps/mobile/app/{(tabs)/search.tsx,owner/create.tsx,owner/listing/[id].tsx,admin/index.tsx,legal/privacy.tsx}.
- Documentation — this file.

