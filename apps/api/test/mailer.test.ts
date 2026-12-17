import { Socket } from 'node:net';
import tls from 'node:tls';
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

  it('opens a fresh verified TLS socket by hostname for each Worker send and rejects untrusted peers', async () => {
    const url = 'smtps://test%40example.test:dummy@smtp.gmail.com:465';
    const { options } = createSmtpTransport(url, true);
    expect(options.secure).toBe(true);
    expect(options.auth?.user).toBe('test@example.test');
    expect(createSmtpTransport(url, false).options.getSocket).toBeUndefined();
    expect(createSmtpTransport('smtp://mail.example.test:587', true).options.getSocket).toBeUndefined();
    const connect = vi.spyOn(tls, 'connect');
    const trusted = new tls.TLSSocket(new Socket());
    const untrusted = new tls.TLSSocket(new Socket());
    try {
      connect.mockReturnValueOnce(trusted).mockReturnValueOnce(untrusted);
      const ready = vi.fn();
      options.getSocket!(options, ready);
      expect(connect).toHaveBeenCalledWith({
        host: 'smtp.gmail.com', servername: 'smtp.gmail.com', port: 465,
        rejectUnauthorized: true, minVersion: 'TLSv1.2',
      });
      expect(ready).not.toHaveBeenCalled();
      trusted.authorized = true;
      trusted.emit('secureConnect');
      await vi.waitFor(() => expect(ready).toHaveBeenCalledExactlyOnceWith(null, { connection: trusted, secured: true }));

      const rejected = vi.fn();
      options.getSocket!(options, rejected);
      untrusted.emit('secureConnect');
      await vi.waitFor(() => expect(rejected).toHaveBeenCalledExactlyOnceWith(expect.any(Error)));
      expect(untrusted.destroyed).toBe(true);
      expect(connect).toHaveBeenCalledTimes(2);
    } finally {
      trusted.destroy();
      untrusted.destroy();
      connect.mockRestore();
    }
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
