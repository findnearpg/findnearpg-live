import { cellToLatLng, latLngToCell } from 'h3-js';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../src/auth.js';
import { config } from '../src/config.js';
import { adminQuery as query } from '../src/db.js';
import { closeDatabase, localDatabase } from '../src/local-database.js';

if (config.appEnv !== 'local' || process.env.E2E_DISPOSABLE !== '1' ||
    !process.env.LOCAL_D1_FILE || !process.env.UPLOAD_DIR ||
    !/^findnearpg_(browser(?:_[a-z0-9]+)?|map_qa)\.sqlite$/.test(path.basename(config.localDatabase))) {
  throw new Error('Use a disposable local browser database and dedicated uploads directory for fixtures.');
}
const mapDemo = process.env.SEED_MAP_DEMO === '1';
if (mapDemo && path.basename(config.localDatabase) !== 'findnearpg_map_qa.sqlite') {
  throw new Error('Map fixtures require the disposable findnearpg_map_qa database');
}
const client = localDatabase();

/** Local fixtures use known passwords and must stay off shared databases. */

const DEMO_DOMAIN = '@findnearpg.test';
const PASSWORDS = {
  tenant: 'TenantDemo123!',
  owner: 'OwnerDemo123!',
  admin: 'AdminDemo123!',
};

const ids = {
  tenant: '11111111-1111-4111-8111-111111111111',
  ownerPriya: '22222222-2222-4222-8222-222222222222',
  ownerArjun: '33333333-3333-4333-8333-333333333333',
  admin: '44444444-4444-4444-8444-444444444444',
  sunrise: 'aaaaaaa1-0000-4000-8000-000000000001',
  nest: 'aaaaaaa2-0000-4000-8000-000000000002',
  ecity: 'aaaaaaa3-0000-4000-8000-000000000003',
  indiranagar: 'aaaaaaa4-0000-4000-8000-000000000004',
  whitefield: 'aaaaaaa5-0000-4000-8000-000000000005',
  jayanagar: 'aaaaaaa6-0000-4000-8000-000000000006',
  btm: 'aaaaaaa7-0000-4000-8000-000000000007',
  completedBooking: 'bbbbbbb1-0000-4000-8000-000000000001',
  openBooking: 'bbbbbbb2-0000-4000-8000-000000000002',
  review: 'ccccccc1-0000-4000-8000-000000000001',
};

const PHOTO_FILES = {
  double: 'single-room.jpg',
  studio: 'studio.jpg',
  terrace: 'terrace.jpg',
  mid: 'bedroom-two.jpg',
} as const;

const assetsDir = path.resolve(import.meta.dirname, '../db/seed-assets');

type RoomSeed = {
  key: string;
  name: string;
  sharing: number;
  rent: number;
  deposit: number;
  total: number;
  available: number;
};

type PropertySeed = {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  address: string;
  area: string;
  gender: 'boys' | 'girls' | 'coed';
  food: 'veg' | 'nonveg' | 'both' | 'none';
  amenities: string[];
  status: 'approved' | 'pending' | 'rejected';
  moderationNote?: string;
  photos: (keyof typeof PHOTO_FILES)[];
  rooms: RoomSeed[];
};

// Synthetic zone centres for the opt-in map preview only.
const demoPins = new Map<string, { lat: number; lng: number }>();
const properties: PropertySeed[] = [
  {
    id: ids.sunrise,
    ownerId: ids.ownerPriya,
    title: 'Sunrise PG for Women, Koramangala 5th Block',
    description:
      'A quiet women-only PG two lanes from the 5th Block food street. Rooms are cleaned daily, meals are home-cooked veg, and the terrace stays open till 10 pm for calls and study. Warden on site, biometric entry after 9 pm.',
    address: '14, 5th Block, 80 Feet Road, Koramangala',
    area: 'Koramangala',
    gender: 'girls',
    food: 'veg',
    amenities: ['WiFi', 'Geyser', 'Laundry', 'CCTV', 'Housekeeping', 'Study desk'],
    status: 'approved',
    photos: ['double', 'mid'],
    rooms: [
      {
        key: 's1',
        name: 'Single occupancy',
        sharing: 1,
        rent: 11500,
        deposit: 11500,
        total: 4,
        available: 1,
      },
      {
        key: 's2',
        name: 'Double sharing',
        sharing: 2,
        rent: 8200,
        deposit: 8200,
        total: 8,
        available: 3,
      },
      {
        key: 's3',
        name: 'Triple sharing',
        sharing: 3,
        rent: 6500,
        deposit: 6500,
        total: 6,
        available: 0,
      },
    ],
  },
  {
    id: ids.nest,
    ownerId: ids.ownerArjun,
    title: 'Nest Co-living, HSR Layout Sector 2',
    description:
      'Co-ed co-living for working professionals with a shared kitchen, co-working corner and weekly housekeeping. Rent includes WiFi, power backup and gym access. Walkable to the 27th Main bus stop and 10 minutes to Silk Board.',
    address: '89, 21st Main Road, Sector 2, HSR Layout',
    area: 'HSR Layout',
    gender: 'coed',
    food: 'both',
    amenities: ['WiFi', 'AC', 'Gym', 'Power backup', 'Housekeeping', 'Fridge'],
    status: 'approved',
    photos: ['studio', 'double'],
    rooms: [
      {
        key: 'n1',
        name: 'Private room',
        sharing: 1,
        rent: 15000,
        deposit: 15000,
        total: 6,
        available: 2,
      },
      {
        key: 'n2',
        name: 'Twin sharing',
        sharing: 2,
        rent: 10500,
        deposit: 10500,
        total: 10,
        available: 4,
      },
    ],
  },
  {
    id: ids.ecity,
    ownerId: ids.ownerPriya,
    title: 'Boys PG near Electronic City Phase 1',
    description:
      'Budget-friendly boys PG for freshers and interns on the Infosys and Wipro shuttle routes. Veg breakfast and dinner, RO water, and a study room on the ground floor. Owned and managed by the family living on site.',
    address: '23, Neeladri Road, Electronic City Phase 1',
    area: 'Electronic City',
    gender: 'boys',
    food: 'veg',
    amenities: ['WiFi', 'Geyser', 'Power backup', 'Study desk'],
    status: 'approved',
    photos: ['mid'],
    rooms: [
      {
        key: 'e1',
        name: 'Double sharing',
        sharing: 2,
        rent: 9000,
        deposit: 9000,
        total: 8,
        available: 2,
      },
      {
        key: 'e2',
        name: 'Triple sharing',
        sharing: 3,
        rent: 7000,
        deposit: 7000,
        total: 9,
        available: 5,
      },
    ],
  },
  {
    id: ids.indiranagar,
    ownerId: ids.ownerArjun,
    title: 'Indiranagar Terrace Rooms, 12th Main',
    description:
      'Four private terrace rooms above a design studio on 12th Main. Each room has an attached bathroom, AC and a small balcony. No meals, but a shared fridge and kettle. Best for people who work late and value quiet.',
    address: '721, 12th Main, Indiranagar',
    area: 'Indiranagar',
    gender: 'coed',
    food: 'none',
    amenities: ['WiFi', 'AC', 'Attached bathroom', 'Fridge'],
    status: 'approved',
    photos: ['terrace'],
    rooms: [
      {
        key: 'i1',
        name: 'Private room',
        sharing: 1,
        rent: 18500,
        deposit: 20000,
        total: 4,
        available: 0,
      },
    ],
  },
  {
    id: ids.whitefield,
    ownerId: ids.ownerArjun,
    title: 'Whitefield PG for Men, Kadugodi',
    description:
      'Newly built rooms for men working in the ITPL corridor, five minutes from Kadugodi tree park. Awaiting the first review visit. Non-veg meals twice a day and a covered two-wheeler parking area.',
    address: '5, Kadugodi Main Road, Whitefield',
    area: 'Whitefield',
    gender: 'boys',
    food: 'nonveg',
    amenities: ['WiFi', 'Parking', 'Laundry', 'Meals'],
    status: 'pending',
    photos: ['double'],
    rooms: [
      {
        key: 'w1',
        name: 'Double sharing',
        sharing: 2,
        rent: 9500,
        deposit: 9500,
        total: 6,
        available: 6,
      },
    ],
  },
  {
    id: ids.jayanagar,
    ownerId: ids.ownerPriya,
    title: 'Jayanagar 4th Block Ladies PG',
    description:
      'Ladies PG a short walk from Jayanagar metro with home-style South Indian meals. Two sharing options, a small library and filtered water on every floor.',
    address: '31, 11th Main, 4th Block, Jayanagar',
    area: 'Jayanagar',
    gender: 'girls',
    food: 'veg',
    amenities: ['WiFi', 'Geyser', 'Laundry', 'CCTV'],
    status: 'pending',
    photos: ['mid'],
    rooms: [
      {
        key: 'j1',
        name: 'Double sharing',
        sharing: 2,
        rent: 9500,
        deposit: 9500,
        total: 8,
        available: 4,
      },
    ],
  },
  {
    id: ids.btm,
    ownerId: ids.ownerArjun,
    title: 'BTM Budget Stay, 2nd Stage',
    description:
      'Short-stay rooms near BTM 2nd Stage. Listing was sent back because the photos did not match the address; the owner is preparing new ones.',
    address: '18, 16th Main, BTM 2nd Stage',
    area: 'BTM Layout',
    gender: 'coed',
    food: 'none',
    amenities: ['WiFi'],
    status: 'rejected',
    moderationNote: 'Photos do not match the address. Add an exterior photo and resubmit.',
    photos: [],
    rooms: [
      {
        key: 'b1',
        name: 'Double sharing',
        sharing: 2,
        rent: 8000,
        deposit: 8000,
        total: 4,
        available: 4,
      },
    ],
  },
];

if (mapDemo) {
  const zones = [
    [ids.nest, 'HSR Layout', 12.910, 77.640, 9700, 'Cedar'],
    [null, 'HSR Layout', 12.919, 77.650, 11500, 'Willow'],
    [ids.sunrise, 'Koramangala', 12.927, 77.620, 12200, 'Mango'],
    [ids.indiranagar, 'Indiranagar', 12.970, 77.640, 14500, 'Jasmine'],
    [ids.ecity, 'Electronic City', 12.845, 77.660, 7200, 'Palm'],
  ] as const;
  for (const [index, [existing, area, latitude, longitude, baseRent, name]] of zones.entries()) {
    const [lat, lng] = cellToLatLng(latLngToCell(latitude, longitude, 8));
    if (existing) demoPins.set(existing, { lat, lng });
    for (const [offset, style] of ['Court', 'House', 'Residency'].entries()) {
      const id = randomUUID();
      const rent = baseRent + offset * 600;
      demoPins.set(id, { lat: lat + (offset - 1) * 0.0007, lng: lng + 0.0005 });
      properties.push({
        id, area, ownerId: ids.ownerArjun, status: 'approved',
        title: name + ' ' + style + ', ' + area,
        description: 'Sample PG for testing map zones, monthly rent and bed availability. This location is fictional.',
        address: 'Demo block ' + (offset + 1) + ', ' + area,
        gender: 'coed', food: 'both', amenities: ['WiFi', 'Geyser'],
        photos: [offset === 0 ? 'studio' : offset === 1 ? 'double' : 'mid'],
        rooms: [{ key: id, name: 'Twin sharing', sharing: 2, rent, deposit: rent * 2,
          total: 10, available: 1 + index + offset }],
      });
    }
  }
}


async function resetDemoData() {
  const fixtures = [ids.admin, ids.ownerPriya, ids.ownerArjun, ids.tenant];
  const emails = ['admin', 'priya', 'arjun', 'tenant'].map((name) => name + DEMO_DOMAIN);
  if (
    (
      await query(
        'select 1 from app_users where id in (select value from json_each(?1)) and email not in (select value from json_each(?2)) limit 1',
        [fixtures, emails],
      )
    ).length
  )
    throw new Error('Unexpected accounts at demo IDs. No data changed.');
  await query(
    'delete from moderation_events where actor_id in (select value from json_each(?1)) and (entity_id in (select value from json_each(?1)) or entity_id in (select id from properties where owner_id in (select value from json_each(?1))))',
    [fixtures],
  );
  await query('delete from booking_requests where tenant_id = ?1', [ids.tenant]);
  await query('delete from properties where owner_id in (select value from json_each(?1)) and is_demo', [fixtures]);
  // Reuse fixture accounts so a reset never bypasses the last-admin guard.
  await query('delete from auth_sessions where user_id in (select value from json_each(?1))', [fixtures]);
  await query('delete from owner_documents where owner_id in (select value from json_each(?1))', [fixtures]);
  await query('delete from notifications where user_id in (select value from json_each(?1))', [fixtures]);
  await query('delete from email_tokens where email in (select value from json_each(?1))', [emails]);
  await query('delete from mail_outbox where to_email in (select value from json_each(?1))', [emails]);
  await query('delete from support_requests where email in (select value from json_each(?1))', [emails]);
  console.log('cleared previous demo accounts and their listings');
}

async function insertUser(
  id: string,
  email: string,
  fullName: string,
  role: 'tenant' | 'owner' | 'admin',
  password: string,
  phone: string,
) {
  await query(
    `insert into app_users (id, email, full_name, phone, role, password_hash, email_verified_at)
     values (?1, ?2, ?3, ?4, ?5, ?6, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
     on conflict (id) do update set
       email = excluded.email, full_name = excluded.full_name, phone = excluded.phone,
       role = excluded.role, password_hash = excluded.password_hash,
       email_verified_at = excluded.email_verified_at`,
    [id, email, fullName, phone, role, await hashPassword(password)],
  );
}

async function seed() {
  const shouldReset = process.argv.includes('--reset');
  if (shouldReset) {
    await resetDemoData();
  } else if (
    (await query("select 1 from app_users where email like '%@findnearpg.test' limit 1")).length
  ) {
    console.log('Demo users already exist. Use db:seed:reset only on disposable data.');
    return;
  }

  await insertUser(
    ids.tenant,
    `tenant${DEMO_DOMAIN}`,
    'Meera Raghavan',
    'tenant',
    PASSWORDS.tenant,
    '9845012301',
  );
  await insertUser(
    ids.ownerPriya,
    `priya${DEMO_DOMAIN}`,
    'Priya Nair',
    'owner',
    PASSWORDS.owner,
    '9845012302',
  );
  await insertUser(
    ids.ownerArjun,
    `arjun${DEMO_DOMAIN}`,
    'Arjun Menon',
    'owner',
    PASSWORDS.owner,
    '9845012303',
  );
  await insertUser(
    ids.admin,
    `admin${DEMO_DOMAIN}`,
    'Ops Admin',
    'admin',
    PASSWORDS.admin,
    '9845012304',
  );

  await query(
    `insert into owner_profiles (user_id, business_name, contact_phone, whatsapp, city, area, bio,
       verification_status, submitted_at, verified_at, verified_by)
     values
       (?1, 'Sunrise Stays', '9845012302', '9845012302', 'Bengaluru', 'Koramangala',
        'Managing three women-first PGs in south Bengaluru since 2016.', 'approved', strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?3),
       (?2, 'Nest Living', '9845012303', '9845012303', 'Bengaluru', 'HSR Layout',
        'Co-living operator with two properties in HSR and Indiranagar.', 'approved', strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?3)
     on conflict (user_id) do update set
       business_name = excluded.business_name, contact_phone = excluded.contact_phone,
       whatsapp = excluded.whatsapp, city = excluded.city, area = excluded.area, bio = excluded.bio,
       verification_status = excluded.verification_status, verified_at = excluded.verified_at,
       verified_by = excluded.verified_by`,
    [ids.ownerPriya, ids.ownerArjun, ids.admin],
  );

  await query(
    `insert into owner_documents (owner_id, doc_type, reference) values
      (?1, 'id_proof', 'Aadhaar ending 4412 (demo reference)'),
      (?1, 'property_proof', 'BBMP khata 2019/114 (demo reference)'),
      (?2, 'id_proof', 'PAN ending 8K4L (demo reference)')
     on conflict do nothing`,
    [ids.ownerPriya, ids.ownerArjun],
  );

  await mkdir(config.uploadDir, { recursive: true });
  const roomIds = new Map<string, string>();

  for (const property of properties) {
    const pin = demoPins.get(property.id);
    await query(
      `insert into properties (id, owner_id, title, description, address, city, area, gender_policy,
         food_policy, amenities, status, moderation_note, submitted_at, published_at, is_demo, pin, h3_cell)
       values (?1, ?2, ?3, ?4, ?5, 'Bengaluru', ?6, ?7, ?8, ?9, ?10, ?11, strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?12, true, ?13, ?14)
       on conflict (id) do update set
         owner_id = excluded.owner_id, title = excluded.title, description = excluded.description,
         address = excluded.address, area = excluded.area, gender_policy = excluded.gender_policy,
         food_policy = excluded.food_policy, amenities = excluded.amenities, status = excluded.status,
         moderation_note = excluded.moderation_note, published_at = excluded.published_at,
         is_demo = true, pin = excluded.pin, h3_cell = excluded.h3_cell`,
      [
        property.id,
        property.ownerId,
        property.title,
        property.description,
        property.address,
        property.area,
        property.gender,
        property.food,
        property.amenities,
        property.status,
        property.moderationNote ?? null,
        property.status === 'approved' ? new Date() : null,
        pin ?? null,
        pin ? latLngToCell(pin.lat, pin.lng, 8) : null,
      ],
    );

    if (property.status === 'approved') {
      await query(
        `insert into moderation_events (entity_type, entity_id, actor_id, action, reason, created_at)
         values ('property', ?1, ?2, 'approve', 'Seeded demo listing approved for local testing', strftime('%Y-%m-%dT%H:%M:%fZ','now','-12 days'))`,
        [property.id, ids.admin],
      );
    } else if (property.status === 'rejected') {
      await query(
        `insert into moderation_events (entity_type, entity_id, actor_id, action, reason, created_at)
         values ('property', ?1, ?2, 'reject', ?3, strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 days'))`,
        [property.id, ids.admin, property.moderationNote ?? 'Needs changes'],
      );
    } else {
      await query(
        `insert into moderation_events (entity_type, entity_id, actor_id, action, created_at)
         values ('property', ?1, ?2, 'submit', strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day'))`,
        [property.id, property.ownerId],
      );
    }

    await query('delete from property_photos where property_id = ?1', [property.id]);
    let order = 0;
    for (const photoKey of property.photos) {
      const fileName = `${property.id}/${randomUUID()}.jpg`;
      const target = path.join(config.uploadDir, fileName);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(assetsDir, PHOTO_FILES[photoKey]), target);
      await query(
        `insert into property_photos (property_id, storage_path, alt_text, is_cover, sort_order)
         values (?1, ?2, ?3, ?4, ?5)`,
        [
          property.id,
          fileName,
          order === 0
            ? `Demo photo of a room at ${property.title}`
            : `Demo photo of the shared area at ${property.title}`,
          order === 0,
          order,
        ],
      );
      order += 1;
    }

    for (const room of property.rooms) {
      const existing = await query<{ id: string }>(
        'select id from room_types where property_id = ?1 and name = ?2',
        [property.id, room.name],
      );
      if (existing[0]) {
        await query(
          `update room_types set sharing = ?2, monthly_rent = ?3, deposit = ?4, total_beds = ?5,
             available_beds = ?6 where id = ?1`,
          [existing[0].id, room.sharing, room.rent, room.deposit, room.total, room.available],
        );
        roomIds.set(`${property.id}:${room.key}`, existing[0].id);
      } else {
        const created = await query<{ id: string }>(
          `insert into room_types (property_id, name, sharing, monthly_rent, deposit, total_beds, available_beds)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7) returning id`,
          [property.id, room.name, room.sharing, room.rent, room.deposit, room.total, room.available],
        );
        roomIds.set(`${property.id}:${room.key}`, created[0]!.id);
      }
    }
    if (property.status === 'approved') {
      await query(`update properties set status = 'approved', published_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') where id = ?1`,[property.id]);
    }
  }

  const sunriseDouble = roomIds.get(`${ids.sunrise}:s2`)!;
  const nestPrivate = roomIds.get(`${ids.nest}:n1`)!;

  await query(
    `insert into booking_requests (id, tenant_id, property_id, room_type_id, rent_at_submission,
       status, visit_at, message, owner_note, terms_accepted_at, decided_at, completed_at, created_at)
     values (?1, ?2, ?3, ?4, 8200, 'completed', date('now','-18 days'), 'Looking for a quiet room from next month.',
       'Visit done at 5 pm. Welcome.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-21 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-20 days'),
       strftime('%Y-%m-%dT%H:%M:%fZ','now','-18 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-21 days'))
     on conflict (id) do update set status = 'completed'`,
    [ids.completedBooking, ids.tenant, ids.sunrise, sunriseDouble],
  );

  await query(
    `insert into reviews (id, booking_id, tenant_id, property_id, rating, body, author_name, created_at)
     values (?1, ?2, ?3, ?4, 5,
       'Meals were genuinely home-style and the warden was helpful on the day I moved in. The double sharing room has enough light for morning study.',
       'Meera', strftime('%Y-%m-%dT%H:%M:%fZ','now','-17 days'))
     on conflict (id) do nothing`,
    [ids.review, ids.completedBooking, ids.tenant, ids.sunrise],
  );

  await query(
    `insert into booking_requests (id, tenant_id, property_id, room_type_id, rent_at_submission,
       status, visit_at, message, terms_accepted_at, created_at)
     values (?1, ?2, ?3, ?4, 15000, 'requested', date('now','+2 days'),
       'Can I visit on Saturday morning? I work at a studio nearby.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 hours'),
       strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 hours'))
     on conflict (id) do nothing`,
    [ids.openBooking, ids.tenant, ids.nest, nestPrivate],
  );

  await query(
    `insert into shortlists (tenant_id, property_id) values (?1, ?2)
     on conflict (tenant_id, property_id) do nothing`,
    [ids.tenant, ids.ecity],
  );

  await query(
    `insert into notifications (user_id, kind, title, body, entity_type, entity_id, created_at) values
      (?1, 'booking_requested', 'Request sent', 'Nest Co-living will confirm your Saturday visit.', 'booking', ?2, strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 hours')),
      (?1, 'listing_approved', 'Listing approved', 'Sunrise PG for Women is live in search.', 'property', ?3, strftime('%Y-%m-%dT%H:%M:%fZ','now','-12 days'))
     `,
    [ids.tenant, ids.openBooking, ids.sunrise],
  );

  await query(
    `insert into support_requests (user_id, email, category, message, created_at) values
      (?1, ?2, 'booking', 'The owner asked me to visit at 6 pm but the app shows 10 am. Can you update it?', strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days'))
     `,
    [ids.tenant, `tenant${DEMO_DOMAIN}`],
  );

  const approved = properties.filter(property => property.status === 'approved').length;
  console.log(`Seeded local demo data: ${properties.length} listings (${approved} approved), 4 accounts`);
}

try {
  client.exec('begin immediate');
  await seed();
  client.exec('commit');
} catch (error) {
  client.exec('rollback');
  console.error('seed failed:', (error as Error).message);
  process.exitCode = 1;
} finally {
  closeDatabase();
}
