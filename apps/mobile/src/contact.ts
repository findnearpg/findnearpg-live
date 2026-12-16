export function phoneHref(phone: string) {
  const digits = phone.replace(/\D/g, '');
  const international = digits.length === 10 && !phone.trim().startsWith('+') ? '91' + digits : digits;
  return /^[1-9]\d{6,14}$/.test(international) ? 'tel:+' + international : null;
}

const email = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
const phone = process.env.EXPO_PUBLIC_SUPPORT_PHONE?.trim();

export const supportEmail = email && /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ? email : null;
const supportPhoneHref = phone && /^\+[1-9][\d\s()-]+$/.test(phone) ? phoneHref(phone) : null;
export const supportPhone = supportPhoneHref && phone ? { href: supportPhoneHref, label: phone } : null;
