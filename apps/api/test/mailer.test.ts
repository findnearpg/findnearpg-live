import { describe, expect, it } from 'vitest';
import { SMTP_TRANSPORT_OPTIONS } from '../src/mailer.js';

describe('SMTP transport security', () => {
  it('requires STARTTLS, validates the server certificate and enforces TLS 1.2+', () => {
    expect(SMTP_TRANSPORT_OPTIONS).toEqual({
      requireTLS: true,
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    });
  });
});
