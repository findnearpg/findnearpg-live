import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { supportRequestSchema } from '@findnearpg/shared';
import { bearerToken, resolveSession } from '../auth.js';
import { config } from '../config.js';
import { adminQuery, withUser } from '../db.js';
import { notFound, tooMany } from '../errors.js';
import { parse } from '../http.js';

export async function publicRoutes(app: FastifyInstance) {
  app.get('/plans', async () => {
    const rows = await withUser({ userId: null, role: 'anon' }, async (client) => (
      await client.query<{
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
    ).rows);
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
        'Booking requests and owner contact are included in this release. Online payments and automatic plan activation are not enabled.',
    };
  });

  const SUPPORT_COOLDOWN_SECONDS = 60;

  app.post('/support', async (request: FastifyRequest) => {
    const input = parse(supportRequestSchema, request.body);
    const token = bearerToken(request);
    const user = token ? await resolveSession(token, request.portal) : null;
    // The id is made here rather than with `returning id`: a signed-out insert
    // has user_id null, which the select policy hides, and `insert ... returning`
    // needs the new row to be selectable.
    const reference = randomUUID();
    await withUser({ userId: user?.id ?? null, role: user?.role ?? 'anon' }, async (client) => {
      const result = await client.query<{ delay: number }>(
        'select fn_support_retry_after($1) as delay',
        [input.email],
      );
      const retryAfterSeconds = result.rows[0]!.delay;
      if (retryAfterSeconds > 0) {
        throw tooMany('We just received a message from this email. Give it a minute.', {
          retryAfterSeconds,
        });
      }
      await client.query(
        `insert into support_requests (id, user_id, email, category, message)
           values ($1, $2, $3, $4, $5)`,
        [reference, user?.id ?? null, input.email, input.category, input.message],
      );
    });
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
       where lower(to_email) = lower($1)
       order by created_at desc limit 5`,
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
