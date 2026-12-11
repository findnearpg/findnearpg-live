import { View } from 'react-native';
import { AppText, Card, Screen } from '../../src/ui';

const SECTIONS = [
  {
    title: 'What we collect',
    body: 'Your name, email address, role and email-confirmation state. Renters: shortlisted listings, visit requests and reviews. Owners: the PG details, photos, rooms, prices, verification details and visit decisions you provide. Everyone: support messages and the notifications we send you.',
  },
  {
    title: 'Why we hold it',
    body: 'To run your account, show listings, pass a visit request to the right owner, keep the rent and deposit as they were when you asked, let you review a completed visit, and answer support messages. We do not sell personal data and we do not use it for advertising.',
  },
  {
    title: 'Who can see what',
    body: 'Search results show PG details, never your account. An owner sees the name and the message of a renter who requested a visit on their listing. Other renters see only your review text, not your email. Moderators see listings and verification documents to approve or reject them.',
  },
  {
    title: 'Contact details',
    body: 'Owner phone numbers and addresses appear in the app only after verification and an accepted visit. Do not store or pass them on.',
  },
  {
    title: 'Passwords and codes',
    body: 'Passwords are stored as slow one-way hashes, never as plain text. Sign-in and reset codes are hashed too, expire after ten minutes, allow five attempts and are rate-limited. Session tokens are random, stored hashed on the server and expire; signing out revokes the session on that device.',
  },
  {
    title: 'Photos and files',
    body: 'Uploads are limited to JPEG, PNG or WebP images up to 5 MB and are checked by file signature, not just the name. Other file types are refused.',
  },
  {
    title: 'Keeping and removing data',
    body: 'We keep records needed for an open visit request, an owner verification or a moderation decision after it is closed. Ask us to remove your account through Help and support; we delete what is not needed for those records and tell you what stays and why.',
  },
  {
    title: 'Where it is processed',
    body: 'The app talks to the FindNearPG API over HTTPS. Production data lives in the project’s Postgres database in the region configured for that environment. Support replies come from the address shown in Help and support.',
  },
] as const;

export default function PrivacyScreen() {
  return (
    <Screen title="Privacy policy" back testID="privacy-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
          Privacy policy.
        </AppText>
        <AppText muted>Last updated 11 December 2026 · FindNearPG, Bengaluru.</AppText>
      </View>
      {SECTIONS.map((section) => (
        <Card key={section.title} style={{ gap: 6 }}>
          <AppText variant="subtitle">{section.title}</AppText>
          <AppText muted style={{ fontSize: 14.5 }}>
            {section.body}
          </AppText>
        </Card>
      ))}
    </Screen>
  );
}
