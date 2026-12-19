import { describe, expect, it, vi } from 'vitest';
import { sendMail } from '../src/mailer.js';
import { createSmtpTransport, SMTP_TRANSPORT_OPTIONS } from '../src/smtp-transport.js';
import { config } from '../src/config.js';
import * as db from '../src/db.js';

describe('SMTP transport security', () => {
  it('requires encryption, validates the server certificate and enforces TLS 1.2+', () => {
    expect(SMTP_TRANSPORT_OPTIONS).toEqual({
      requireTLS: true,
      connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    });
  });

  it('uses verified TLS for standard SMTP providers', () => {
    const url = 'smtps://test%40example.test:dummy@smtp.gmail.com:465';
    const { options } = createSmtpTransport(url);
    expect(options.secure).toBe(true);
    expect(options.auth?.user).toBe('test@example.test');
    expect(options.requireTLS).toBe(true);
    expect(options.tls).toEqual({ minVersion: 'TLSv1.2', rejectUnauthorized: true });
    expect(options.connectionTimeout).toBe(5000);
    expect(createSmtpTransport('smtp://mail.example.test:587').options.requireTLS).toBe(true);
  });

  it('never writes staging codes to the local mail sink when SMTP is absent', async () => {
    const previous = config.appEnv;
    const query = vi.spyOn(db, 'adminQuery').mockResolvedValue([]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      config.appEnv = 'staging';
      await expect(sendMail({ to: 'private@example.test', subject: 'private', text: 'private' }))
        .rejects.toMatchObject({ statusCode: 503, code: 'mail_unconfirmed' });
      expect(query).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledExactlyOnceWith('{"event":"mail_delivery_unconfirmed","stage":"configuration"}');
    } finally {
      config.appEnv = previous;
      log.mockRestore();
      query.mockRestore();
    }
  });
});
