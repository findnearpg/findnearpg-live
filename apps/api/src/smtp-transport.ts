import nodemailer, { type SMTPTransportOptions } from 'nodemailer';

export const SMTP_TRANSPORT_OPTIONS = {
  requireTLS: true,
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
  tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
};

export function createSmtpTransport(url: string) {
  const options: SMTPTransportOptions = { url, ...SMTP_TRANSPORT_OPTIONS };
  return nodemailer.createTransport(options);
}
