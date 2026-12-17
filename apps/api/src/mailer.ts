import { config } from './config.js';
import { adminQuery } from './db.js';
import { ApiError } from './errors.js';
import { createSmtpTransport } from './smtp-transport.js';

type Mail = { to: string; subject: string; text: string };

let transporter: ReturnType<typeof createSmtpTransport> | null = null;

function smtp() {
  if (!config.smtpUrl) return null;
  transporter ??= createSmtpTransport(config.smtpUrl, process.env.FINDNEARPG_WORKER === '1');
  return transporter;
}

/**
 * Local development writes mail to mail_outbox (readable through
 * the dev endpoint only). Production requires SMTP and never stores plaintext codes.
 */
export async function sendMail(mail: Mail): Promise<void> {
  if (config.smtpUrl || config.appEnv !== 'local') {
    try {
      const transport = smtp();
      if (!transport) throw new Error('Mail disabled');
      await transport.sendMail({ from: config.mailFrom, ...mail });
      return;
    } catch (error) {
      // Provider errors can contain recipient addresses and SMTP transcripts.
      // The server may already have accepted the message. Do not replay it.
      const code = error instanceof Error && 'code' in error ? error.code : undefined;
      console.error(JSON.stringify({
        event: 'mail_delivery_unconfirmed',
        stage: config.smtpUrl ? 'smtp' : 'configuration',
        code: typeof code === 'string' && /^(ECONNECTION|ESOCKET|ETIMEDOUT|EAUTH|ETLS|EDNS)$/.test(code)
          ? code : undefined,
      }));
      throw new ApiError(503, 'Email delivery could not be confirmed. Check your inbox before requesting another code.', 'mail_unconfirmed');
    }
  }
  await adminQuery('insert into mail_outbox (to_email, subject, body) values (?1, ?2, ?3)', [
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
