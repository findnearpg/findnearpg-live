# Genuine PG intake and publication

Use a separate copy per PG in the restricted operations system. Leave this file blank. The owner enters personal details and proof references directly in the owner portal. Keep codes, passwords, raw identity numbers, photos and private addresses out of tickets, Git, chat and public QA reports. This worksheet follows the [shared validators](../packages/shared/src/index.ts) and [owner API](../apps/api/src/routes/owner.ts).

## 1. Owner and permission

| Field | Value to complete securely |
| --- | --- |
| Market, environment, assigned operator, intake date, internal reference | ___ |
| Authority to list, consent date, approved public contact, address and map precision, photo rights, permitted channels, withdrawal contact | ___ |
| Full name (2–80 characters), valid email (up to 254) | ___ |
| Business or PG name (3–90), contact mobile (10 digits starting 6–9, optional +91), optional WhatsApp in same format | ___ |
| Business city (3–60), locality (3–80), optional description (up to 600) | ___ |
| Proof type and secure reference (4–120 characters per reference) | ___ |
| Owner ID, administrator decision, reason, reviewer, date, next review | ___ |

1. Choose **Owner** at the owner portal. Register with a unique password of 8–72 characters entered privately. Verify the six-digit email code within ten minutes. After the cooldown request a fresh code if needed. Never send a code to staff.
2. Enter the business details and at least one reference for identity or property proof (`id_proof` or `property_proof`, up to four via the API). Use only the protected verification flow. The administrator checks authority and contact, then approves or returns the profile for correction. Keep proof information out of listing text.
3. Confirm which facts may be disclosed before submitting. Stop if authority, rights, location or price cannot be confirmed.

## 2. Property record

| Field | Value |
| --- | --- |
| Title (6–90), factual description (20–2,000) | ___ |
| Street address (8–200), city (3–60), locality (3–80) | ___ |
| Optional confirmed pin, latitude −90 to 90 and longitude −180 to 180 together, or omit | ___ |
| Occupancy policy, choose boys, girls or coed | ___ |
| Meals, choose veg, nonveg, both or none. Describe inclusions and extra charges | ___ |
| Confirmed amenities, maximum 20 entries up to 40 characters each | ___ |
| Terms, deposit return rules, utilities, viewing hours, availability as of and next update | ___ |
| Source and verification date for each locality or distance claim | ___ |

Searchable amenities include WiFi, AC, Geyser, Laundry, Parking, Power backup, CCTV, Housekeeping, Gym, Study desk, Attached bathroom and Fridge. Leave unverified items out. Enter **one to ten** room types. Duplicate the blank row as needed. All amounts and counts are integers.

| Name (2–40) | Sharing (1–6) | Monthly INR (1,000–500,000) | Deposit INR (0–1,000,000) | Total beds (1–200) | Free beds (0 to total) |
| --- | --- | --- | --- | --- | --- |
| ___ | ___ | ___ | ___ | ___ | ___ |

Save the draft. Upload current authorized JPEG, PNG or WebP files individually, up to 5 MiB each and twelve per property. Inspect the result, remove identifiable people, documents and private details before upload, check the description and put the intended cover first. Keep the source and permission record private.

| Photo reference | Subject and description | Permission date | Cover and display order | Render checked |
| --- | --- | --- | --- | --- |
| ___ | ___ | ___ | ___ | ___ |

## 3. Review, visibility and follow-up

- [ ] Owner checks all room prices, bed counts, contact permissions and photos, then submits. Record draft ID ___, submission time ___, pending state ___. A pending listing must stay hidden.
- [ ] Administrator independently matches owner approval, property facts, room, photos and permissions. Return discrepancies for correction. Record decision ___, reviewer ___, time ___ and publication ID ___. Never approve a demo record for public inventory.
- [ ] In a signed-out session compare all-city, city and locality search, listing URL, room details and cover to the approved record. Check that verification data is absent and the listing appears in the eligible sitemap only on the approved public origin. Record time ___ and redacted result ___.
- [ ] With the consenting renter and owner, choose an available room, accept visit terms, select a valid date, optionally add a message (up to 400 characters) and request once. Owner accepts or declines. Check notifications, both histories and the receipt against one request ID ___. Only record completion after a real visit. Reviews must be genuine.
- [ ] Confirm an authorized availability change on the owner dashboard and in anonymous search. Record old and new counts ___ and time ___. Zero beds means full. It does not withdraw the property.
- [ ] On withdrawal, reconcile open visits, archive through the owner portal and confirm disappearance from search, listing detail, public images and sitemap. Record authorization ___ and result ___. Exercise destructive lifecycle cases on isolated staging unless explicitly approved for the live record.

If results are empty, first check status and response validity. Reconcile approved, non-demo, non-archived properties by geography and owner status before classifying a supply issue. Escalate mismatched counts, missing media or non-success responses to the service operator.
