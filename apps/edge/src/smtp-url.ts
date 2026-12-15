type SmtpEnvironment = {
  smtpUrl?: string;
  emailUser?: string;
  emailPassword?: string;
};

/** Preserve SMTP_URL support and use Google SMTP when account secrets are supplied. */
export function resolveSmtpUrl(environment: SmtpEnvironment): string | undefined {
  const configuredUrl = environment.smtpUrl?.trim();
  if (configuredUrl) return configuredUrl;

  const emailUser = environment.emailUser?.trim();
  const emailPassword = environment.emailPassword;
  if (!emailUser && !emailPassword) return undefined;
  if (!emailUser || !emailPassword) {
    throw new Error('Google SMTP requires both EMAIL_USER and EMAIL_PASSWORD.');
  }

  const encodeCredential = (value: string) => encodeURIComponent(value)
    .replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `smtp://${encodeCredential(emailUser)}:${encodeCredential(emailPassword)}@smtp.gmail.com:587`;
}
