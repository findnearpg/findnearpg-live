import nodemailer from 'nodemailer';
import { config } from './config.js';
import { adminQuery } from './db.js';
import { ApiError } from './errors.js';

type Mail = { to: string; subject: string; text: string };

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
export const SMTP_TRANSPORT_OPTIONS = {
  requireTLS: true,
  tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
};

function smtp() {
  if (!config.smtpUrl) return null;
  transporter ??= nodemailer.createTransport({ url: config.smtpUrl, ...SMTP_TRANSPORT_OPTIONS });
  return transporter;
}

/**
 * Local development writes mail to mail_outbox (readable through
 * the dev endpoint only). Production requires SMTP_URL and never stores codes.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const smtpTransport = smtp();
  if (smtpTransport) {
    await smtpTransport.sendMail({
      from: config.mailFrom,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });
    return;
  }
  if (config.isProduction) {
    throw new ApiError(503, 'Email delivery is temporarily unavailable.');
  }
  await adminQuery('insert into mail_outbox (to_email, subject, body) values ($1, $2, $3)', [
    mail.to,
    mail.subject,
    mail.text,
  ]);

}

export function otpMail(code: string, purpose: 'signup_verify' | 'password_reset'): Mail {
  const subject =
    purpose === 'signup_verify' ? 'Your FindNearPG verification code' : 'Reset your FindNearPG password';
  const text = [
    `Your FindNearPG code is ${code}.`,
    'It expires in 10 minutes. If you did not request it, ignore this email.',
  ].join('\n\n');
  return { to: '', subject, text };
}
