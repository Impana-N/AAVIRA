import { config } from './config.js';
import { createDatabase, migrate, type Db } from './db/index.js';
import { hashPassword, randomToken } from './lib/security.js';
import { newId, nowIso, slugify } from './lib/util.js';

const COUPLE_PASSWORD = process.env.DEMO_COUPLE_PASSWORD ?? 'AaviraDemo!2026';
const ADMIN_PASSWORD = config.admin.password || 'AaviraAdmin!2026';

interface SeedItem {
  title: string;
  description: string;
  category: 'physical' | 'experience' | 'goal';
  targetInr: number;
  minInr: number;
  image: string;
  contributions: { name: string; email: string; inr: number; message?: string; anonymous?: boolean; daysAgo: number }[];
}

const ITEMS: SeedItem[] = [
  {
    title: 'A teak dining table for our first home',
    description:
      'We have spent three years eating dinner on the floor of a rented flat. This hand-finished teak table is the first piece of furniture we will buy together.',
    category: 'physical',
    targetInr: 85000,
    minInr: 1000,
    image:
      'https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80',
    contributions: [
      { name: 'Meera & Rohan', email: 'meera.rohan@example.com', inr: 15000, message: 'For a lifetime of dinners.', daysAgo: 21 },
      { name: 'Kabir Malhotra', email: 'kabir.m@example.com', inr: 11000, daysAgo: 18 },
      { name: 'The Iyer Family', email: 'iyers@example.com', inr: 20000, message: 'May your home always be full.', daysAgo: 12 },
      { name: 'Sneha Rao', email: 'sneha.rao@example.com', inr: 6000, anonymous: true, daysAgo: 6 },
    ],
  },
  {
    title: 'Honeymoon in Kyoto',
    description:
      'Nine days in Kyoto during cherry blossom season — ryokan mornings, the Philosopher’s Path and one very extravagant kaiseki dinner.',
    category: 'experience',
    targetInr: 250000,
    minInr: 2500,
    image:
      'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=1200&q=80',
    contributions: [
      { name: 'Aarav Shetty', email: 'aarav.s@example.com', inr: 40000, message: 'Book the window seats.', daysAgo: 24 },
      { name: 'Priya Nair', email: 'priya.nair@example.com', inr: 25000, daysAgo: 16 },
      { name: 'Vikram & Latha', email: 'vikram.latha@example.com', inr: 35000, message: 'Sakura season is worth every rupee.', daysAgo: 9 },
      { name: 'Ananya’s colleagues', email: 'studio@example.com', inr: 45000, daysAgo: 4 },
    ],
  },
  {
    title: 'Espresso machine for slow mornings',
    description: 'Arjun makes a passable filter coffee. We would like to help him improve.',
    category: 'physical',
    targetInr: 45000,
    minInr: 500,
    image:
      'https://images.unsplash.com/photo-1556909212-d5b604d0c90d?auto=format&fit=crop&w=1200&q=80',
    contributions: [
      { name: 'Nikhil Verma', email: 'nikhil.v@example.com', inr: 20000, message: 'Barista bootcamp included.', daysAgo: 20 },
      { name: 'Tara Menon', email: 'tara.m@example.com', inr: 15000, daysAgo: 14 },
      { name: 'Ananya’s cousins', email: 'cousins@example.com', inr: 10000, daysAgo: 5 },
    ],
  },
  {
    title: 'A cooking class in Jaipur',
    description: 'One afternoon learning the family recipes we keep failing to recreate from memory.',
    category: 'experience',
    targetInr: 15000,
    minInr: 500,
    image:
      'https://images.unsplash.com/photo-1600891964092-4316c288032e?auto=format&fit=crop&w=1200&q=80',
    contributions: [
      { name: 'Devika Sen', email: 'devika.sen@example.com', inr: 9000, message: 'Learn the dal. Please.', daysAgo: 11 },
      { name: 'Rahul Bhatia', email: 'rahul.b@example.com', inr: 6000, daysAgo: 3 },
    ],
  },
  {
    title: 'Our first home fund',
    description:
      'A modest contribution towards the deposit on a two-bedroom flat with a balcony big enough for plants.',
    category: 'goal',
    targetInr: 500000,
    minInr: 5000,
    image:
      'https://images.unsplash.com/photo-1522199755839-a2bacb67c546?auto=format&fit=crop&w=1200&q=80',
    contributions: [
      { name: 'Ananya’s parents', email: 'family.iyer@example.com', inr: 100000, message: 'Our blessings, always.', daysAgo: 30 },
      { name: 'Arjun’s parents', email: 'family.menon@example.com', inr: 100000, daysAgo: 28 },
      { name: 'Siddharth Kulkarni', email: 'sid.k@example.com', inr: 10000, anonymous: true, daysAgo: 7 },
    ],
  },
  {
    title: 'A handwoven Benarasi saree',
    description: 'For the reception — six yards of silk from a weaver Ananya has been following for years.',
    category: 'physical',
    targetInr: 60000,
    minInr: 2000,
    image:
      'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=1200&q=80',
    contributions: [],
  },
];

function isoDaysAgo(days: number, hoursOffset = 0): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(9 + hoursOffset, 24, 0, 0);
  return date.toISOString();
}

function addVerifiedContribution(
  db: Db,
  params: {
    weddingId: string;
    itemId: string;
    name: string;
    email: string;
    amount: number;
    message?: string;
    anonymous?: boolean;
    createdAt: string;
  },
): void {
  const contributionId = newId('con');
  const paymentId = newId('pay');
  const receipt = `AAV-${randomToken(3).toUpperCase()}`;

  db.prepare(
    `INSERT INTO contributions (
       id, wedding_id, item_id, payment_id, guest_name, guest_email, message, amount, currency,
       is_anonymous, status, receipt_code, ip, created_at, verified_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'verified', ?, NULL, ?, ?)`,
  ).run(
    contributionId,
    params.weddingId,
    params.itemId,
    paymentId,
    params.name,
    params.email,
    params.message ?? null,
    params.amount,
    params.anonymous ? 1 : 0,
    receipt,
    params.createdAt,
    params.createdAt,
  );

  db.prepare(
    `INSERT INTO payments (
       id, contribution_id, provider, provider_order_id, provider_payment_id, amount, currency,
       status, method, signature_verified, refunded_amount, created_at, updated_at
     ) VALUES (?, ?, 'sandbox', ?, ?, ?, 'INR', 'captured', 'sandbox_upi', 1, 0, ?, ?)`,
  ).run(
    paymentId,
    contributionId,
    `order_sbx_seed_${randomToken(6)}`,
    `pay_sbx_seed_${randomToken(6)}`,
    params.amount,
    params.createdAt,
    params.createdAt,
  );
}

/** Idempotent demo seed: only runs when the database has no users yet. */
export function seedDemoData(db: Db): boolean {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number };
  if (existing.c > 0) return false;

  const now = nowIso();

  const coupleId = newId('usr');
  const partnerId = newId('usr');
  const adminId = newId('usr');

  db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, phone, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'couple', ?, ?, ?)`,
    ).run(
      coupleId,
      'ananya@aavira.in',
      hashPassword(COUPLE_PASSWORD),
      'Ananya Iyer',
      '+91 98450 11223',
      now,
      now,
    );

    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'couple', ?, ?)`,
    ).run(partnerId, 'arjun@aavira.in', hashPassword(COUPLE_PASSWORD), 'Arjun Menon', now, now);

    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
    ).run(adminId, config.admin.email, hashPassword(ADMIN_PASSWORD), 'AAVIRA Concierge', now, now);

    const weddingId = newId('wed');
    db.prepare(
      `INSERT INTO weddings (
         id, slug, owner_id, partner_one, partner_two, wedding_date, venue, city, country, story, description,
         cover_image_url, theme, visibility, currency, allow_anonymous, show_contributor_names, show_guestbook,
         show_goal_amounts, thank_you_note, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'India', ?, ?, ?, 'ivory', 'public', 'INR', 1, 1, 1, 1, ?, ?, ?)`,
    ).run(
      weddingId,
      'ananya-and-arjun',
      coupleId,
      'Ananya',
      'Arjun',
      '2027-02-14',
      'The Leela Palace, Bengaluru',
      'Bengaluru',
      'We met in a badly lit studio in Bengaluru in 2019, arguing over the same easel. Six years, four cities and one very persistent cat later, we are getting married. Thank you for being part of it.',
      'Two days of ceremony, filter coffee at dawn and a great deal of dancing. We would rather have your presence than another crystal bowl — so we have gathered the things we truly hope for.',
      'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1600&q=80',
      'Your generosity has already made us cry twice. Thank you for starting our life together with such warmth.',
      now,
      now,
    );

    db.prepare(
      `INSERT INTO wedding_members (id, wedding_id, user_id, role, created_at) VALUES (?, ?, ?, 'partner', ?)`,
    ).run(newId('mem'), weddingId, partnerId, now);

    const events: [string, string, string, string, string, string][] = [
      ['Mehendi', '2027-02-12', '16:00', 'The Taj West End, Bengaluru', 'Garden formal', 'Sangeet performances begin at 19:00'],
      ['Haldi', '2027-02-13', '10:00', 'Family residence, Jayanagar', 'Yellow and white', 'Breakfast will be served from 9:30'],
      ['Wedding Ceremony', '2027-02-14', '19:30', 'The Leela Palace, Bengaluru', 'Traditional', 'Muhurtham at 20:15 sharp'],
      ['Reception', '2027-02-15', '19:00', 'The Leela Palace, Bengaluru', 'Black tie', 'Dinner and dancing'],
    ];

    events.forEach(([title, date, time, venue, dressCode, notes], index) => {
      db.prepare(
        `INSERT INTO wedding_events (id, wedding_id, title, event_date, start_time, venue, address, dress_code, notes, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(newId('evt'), weddingId, title, date, time, venue, 'Bengaluru, Karnataka', dressCode, notes, index, now);
    });

    ITEMS.forEach((item, index) => {
      const itemId = newId('itm');
      const createdAt = isoDaysAgo(34 - index);
      db.prepare(
        `INSERT INTO wishlist_items (
           id, wedding_id, title, description, category, image_url, target_amount, min_contribution,
           allow_overfunding, status, visibility, sort_order, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', 'public', ?, ?, ?)`,
      ).run(
        itemId,
        weddingId,
        item.title,
        item.description,
        item.category,
        item.image,
        item.targetInr * 100,
        item.minInr * 100,
        index,
        createdAt,
        createdAt,
      );

      item.contributions.forEach((contribution, contributionIndex) => {
        addVerifiedContribution(db, {
          weddingId,
          itemId,
          name: contribution.name,
          email: contribution.email,
          amount: contribution.inr * 100,
          message: contribution.message,
          anonymous: contribution.anonymous,
          createdAt: isoDaysAgo(contribution.daysAgo, contributionIndex),
        });
      });

      const raised = (db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM contributions WHERE item_id = ? AND status = 'verified'")
        .get(itemId) as { total: number }).total;

      if (raised >= item.targetInr * 100) {
        db.prepare("UPDATE wishlist_items SET status = 'completed' WHERE id = ?").run(itemId);
      }
    });

    const messages: [string, string, boolean][] = [
      ['Meera & Rohan', 'The Kyoto fund is the best wedding registry idea we have ever seen. Have the most beautiful life.', false],
      ['Kabir Malhotra', 'Ananya, you were the first person who ever told me my work was good enough. Wishing you both everything.', false],
      ['A well-wisher', 'May your home always smell of filter coffee and fresh paint.', true],
      ['The Iyer Family', 'Two families, one long table. We cannot wait.', false],
      ['Sneha Rao', 'Sending so much love from Toronto. Save me a dance at the reception.', false],
    ];

    messages.forEach(([name, message, anonymous], index) => {
      db.prepare(
        `INSERT INTO guest_messages (id, wedding_id, guest_name, guest_email, message, status, is_anonymous, created_at, moderated_at, moderated_by)
         VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?)`,
      ).run(
        newId('msg'),
        weddingId,
        name,
        anonymous ? null : 'guest@example.com',
        message,
        anonymous ? 1 : 0,
        isoDaysAgo(index + 1),
        now,
        coupleId,
      );
    });

    db.prepare(
      `INSERT INTO guest_messages (id, wedding_id, guest_name, guest_email, message, status, is_anonymous, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', 0, ?)`,
    ).run(
      newId('msg'),
      weddingId,
      'Ravi Kumar',
      'ravi.k@example.com',
      'Congratulations! Please find my investment proposal attached for the couple.',
      isoDaysAgo(2),
    );

    for (let day = 0; day < 14; day += 1) {
      const views = 6 + Math.floor(Math.random() * 18);
      for (let i = 0; i < views; i += 1) {
        db.prepare(
          'INSERT INTO page_views (id, wedding_id, visitor_key, referrer, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(
          newId('pvw'),
          weddingId,
          `seed_${day}_${i}_${randomToken(3)}`,
          i % 3 === 0 ? 'https://instagram.com' : 'direct',
          'seed',
          isoDaysAgo(day, i % 8),
        );
      }
    }

    db.prepare(
      `INSERT INTO notifications (id, user_id, wedding_id, type, title, body, created_at)
       VALUES (?, ?, ?, 'contribution', 'New contribution of ₹4,500', 'Ananya’s colleagues contributed towards Honeymoon in Kyoto.', ?)`,
    ).run(newId('ntf'), coupleId, weddingId, isoDaysAgo(4));

    db.prepare(
      `INSERT INTO notifications (id, user_id, wedding_id, type, title, body, created_at)
       VALUES (?, ?, ?, 'guestbook', 'New guestbook wish awaiting review', 'Ravi Kumar left a wish on your page.', ?)`,
    ).run(newId('ntf'), coupleId, weddingId, isoDaysAgo(2));

    db.prepare(
      `INSERT INTO support_tickets (id, user_id, name, email, subject, message, status, priority, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', 'normal', ?, ?)`,
    ).run(
      newId('sup'),
      coupleId,
      'Ananya Iyer',
      'ananya@aavira.in',
      'Can we hide contributor amounts on the public page?',
      'We would like guests to see progress towards each wish, but not the individual amounts. Is that possible today?',
      isoDaysAgo(3),
      isoDaysAgo(3),
    );

    db.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, metadata, created_at)
       VALUES (?, ?, ?, 'seed.demo_data', 'wedding', ?, ?, ?)`,
    ).run(
      newId('aud'),
      adminId,
      config.admin.email,
      weddingId,
      JSON.stringify({ slug: slugify('ananya-and-arjun'), items: ITEMS.length }),
      now,
    );
  })();

  return true;
}

const isDirectRun = process.argv[1] && process.argv[1].includes('seed');

if (isDirectRun) {
  const db = createDatabase(config.databaseFile);
  migrate(db);
  const seeded = seedDemoData(db);
  console.log(
    seeded
      ? `Seeded AAVIRA demo data.\n  Couple: ananya@aavira.in / ${COUPLE_PASSWORD}\n  Admin:  ${config.admin.email} / ${ADMIN_PASSWORD}`
      : 'Database already contains users — seed skipped.',
  );
  db.close();
}
