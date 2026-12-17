import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { supportRequestSchema } from '@findnearpg/shared';
import { bearerToken, resolveSession } from '../auth.js';
import { config } from '../config.js';
import { adminQuery } from '../db.js';
import * as db from '../db.js';
import { notFound, tooMany } from '../errors.js';
import { parse } from '../http.js';

export async function publicRoutes(app: FastifyInstance) {
  app.get('/plans', async () => {
    const rows = await (
      await db.query<{
        code: string;
        name: string;
        price_inr: number;
        billing_period: string;
        summary: string;
        entitlements: string[];
        is_purchasable: boolean;
      }>(
        `select code, name, price_inr, billing_period, summary, entitlements, is_purchasable
         from plan_definitions where is_active order by sort_order asc`,
      )
    ).rows;
    return {
      items: rows.map((row) => ({
        code: row.code,
        name: row.name,
        priceInr: row.price_inr,
        billingPeriod: row.billing_period,
        summary: row.summary,
        entitlements: row.entitlements,
        isPurchasable: row.is_purchasable,
      })),
      paymentsEnabled: false,
      notice:
        'Visit requests and owner contact are included in this release. Online payments and automatic plan activation are not enabled.',
    };
  });

  const SUPPORT_COOLDOWN_SECONDS = 60;

  app.post('/support', async (request: FastifyRequest) => {
    const input = parse(supportRequestSchema, request.body);
    const token = bearerToken(request);
    const user = token ? await resolveSession(token, request.portal) : null;
    const reference = randomUUID();
    const result = await adminQuery(
      `insert into support_requests (id, user_id, email, category, message)
       select ?1, ?2, ?3, ?4, ?5 where not exists (
         select 1 from support_requests where lower(email) = lower(?3)
           and created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 seconds'))
       returning id`,
      [reference, user?.id ?? null, input.email, input.category, input.message],
    );
    if (!result.length) {
      const [recent] = await adminQuery<{ created_at: string }>(
        'select created_at from support_requests where lower(email) = lower(?1) order by created_at desc limit 1',
        [input.email],
      );
      const wait = recent ? (Date.parse(recent.created_at) - Date.now()) / 1000 : 0;
      throw tooMany('We just received a message from this email. Give it a minute.', {
        retryAfterSeconds: Math.max(1, Math.ceil(SUPPORT_COOLDOWN_SECONDS + wait)),
      });
    }
    return {
      ok: true,
      reference: reference.slice(0, 8).toUpperCase(),
      message: `Support request ${reference.slice(0, 8).toUpperCase()} received. A team member will follow up using the email address you provided.`,
      resendAfterSeconds: SUPPORT_COOLDOWN_SECONDS,
    };
  });

  // Local only: lets QA read the OTP that was written to the mail sink.
  app.get('/dev/outbox', async (request) => {
    if (config.appEnv !== 'local') throw notFound('Not found');
    const { to } = request.query as { to?: string };
    if (typeof to !== 'string' || !to.trim()) throw notFound('Not found');
    const rows = await adminQuery<{ to_email: string; subject: string; body: string; created_at: Date }>(
      `select to_email, subject, body, created_at from mail_outbox
       where lower(to_email) = lower(?1)
       order by created_at desc, rowid desc limit 5`,
      [to ?? null],
    );
    return {
      items: rows.map((row) => ({
        to: row.to_email,
        subject: row.subject,
        body: row.body,
        createdAt: row.created_at,
      })),
    };
  });
}
