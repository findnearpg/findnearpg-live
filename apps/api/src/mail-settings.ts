import { emailSchema } from '@findnearpg/shared';

type SmtpEnvironment = {
  smtpUrl?: string;
  emailUser?: string;
  emailPassword?: string;
  mailFrom?: string;
};

/** Preserve SMTP_URL support and use Google SMTP when account secrets are supplied. */
export function resolveMailSettings(environment: SmtpEnvironment) {
  const configuredUrl = environment.smtpUrl?.trim();
  const mailFrom = environment.mailFrom?.trim() ?? '';
  if (configuredUrl) return { smtpUrl: configuredUrl, mailFrom };

  const emailUser = environment.emailUser?.trim();
  const password = environment.emailPassword?.trim();
  // Google displays App Passwords as four groups of four characters.
  const emailPassword = password && /^(?:[a-zA-Z0-9]{4}\s+){3}[a-zA-Z0-9]{4}$/.test(password)
    ? password.replace(/\s+/g, '') : password;
  if (!emailUser && !emailPassword) return { smtpUrl: '', mailFrom };
  if (!emailUser || !emailPassword) {
    throw new Error('Google SMTP requires both EMAIL_USER and EMAIL_PASSWORD.');
  }
  if (!emailSchema.safeParse(emailUser).success) throw new Error('Set EMAIL_USER to a valid Google email address.');

  const encodeCredential = (value: string) => encodeURIComponent(value)
    .replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return {
    smtpUrl: `smtps://${encodeCredential(emailUser)}:${encodeCredential(emailPassword)}@smtp.gmail.com:465`,
    // Avoid stale sender settings from another provider when using the Gmail account.
    mailFrom: `FindNearPG <${emailUser}>`,
  };
}
