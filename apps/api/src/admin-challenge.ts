import { createHmac } from 'node:crypto';

export function signAdminChallenge(email: string, secret: string) {
  const payload = Buffer.from(JSON.stringify({ email, issued: Date.now() })).toString('base64url');
  const signature = createHmac('sha256', secret).update('admin-google:' + payload).digest('base64url');
  return payload + '.' + signature;
}
