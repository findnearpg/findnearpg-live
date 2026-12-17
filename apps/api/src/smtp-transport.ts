import { once } from 'node:events';
import tls from 'node:tls';
import nodemailer, { type SMTPTransportOptions } from 'nodemailer';

export const SMTP_TRANSPORT_OPTIONS = {
  requireTLS: true,
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
  tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
};

// Let Workers resolve the hostname and negotiate TLS in one connection. Passing
// a pre-resolved IP to the socket or upgrading it with STARTTLS can fail there.
async function connectWorkerSmtp(host: string, port: number) {
  const socket = tls.connect({ host, port, servername: host, ...SMTP_TRANSPORT_OPTIONS.tls });
  try {
    await once(socket, 'secureConnect', { signal: AbortSignal.timeout(SMTP_TRANSPORT_OPTIONS.connectionTimeout) });
    if (!socket.authorized) throw new Error('SMTP certificate verification failed');
    return socket;
  } catch (error) {
    socket.destroy();
    throw error;
  }
}

export function createSmtpTransport(url: string, worker: boolean) {
  const options: SMTPTransportOptions = { url, ...SMTP_TRANSPORT_OPTIONS };
  const endpoint = new URL(url);
  if (worker && endpoint.protocol === 'smtps:' && endpoint.hostname === 'smtp.gmail.com' && endpoint.port === '465') {
    // A new connection belongs to each send, even though we reuse the transport.
    options.getSocket = (_options, callback) => {
      void connectWorkerSmtp(endpoint.hostname, Number(endpoint.port)).then(
        (connection) => callback(null, { connection, secured: true }),
        (error: Error) => callback(error),
      );
    };
  }
  return nodemailer.createTransport(options);
}
