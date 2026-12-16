import { View } from 'react-native';
import { AppText, Card, Screen } from '../../src/ui';

const SECTIONS = [
  {
    title: 'Optional location search',
    body: 'Use current location asks for permission when you tap it. On the renter website, your browser matches your location to nearby place names using a local index. In the app, your phone’s location service converts coordinates into a place name. FindNearPG receives search terms such as city and locality, not your coordinates. Near me converts your position on your device and sends an approximate grid identifier and radius for distance matching. Saved searches can include these on this device. Opening OpenStreetMap shares the property pin with that service. Owners can supply a property pin for distance matching and admin review. Public results show the approximate zone. Recent location choices are kept in memory. You can search manually and manage permission in your browser or phone settings.',
  },
  {
    title: 'Optional device notifications',
    body: 'If you turn on push alerts, we use a device notification token to send a generic update through Expo and Apple or Google. Message details stay in your inbox. Turn alerts off in Notifications. Registrations are removed after the session ends.',
  },
  {
    title: 'What we collect',
    body: 'We store your name, email, optional phone, account role, sign-in records, shortlists, visit requests, reviews, support messages and notifications. Owners also provide listing details, photos, verification references and visit decisions.',
  },
  {
    title: 'Why we hold it',
    body: 'To run your account, show listings, pass a visit request to the right owner, keep the rent as it was when you asked, let you review a completed visit, and answer support messages. We do not sell personal data and we do not use it for advertising.',
  },
  {
    title: 'Who can see what',
    body: 'Search results show PG details, never your account. An owner sees the name, optional phone number and message of a renter who requested a visit on their listing. Other renters see your first name, rating and review. Moderators see listings and verification documents to approve or reject them.',
  },
  {
    title: 'Contact details',
    body: 'A published listing shows the property address. The verified owner’s contact details are public on the listing, including before a visit request. Use them only to arrange a visit.',
  },
  {
    title: 'Passwords and codes',
    body: 'Passwords are stored as slow one-way hashes, never as plain text. Sign-in and reset codes are hashed too, expire after ten minutes, allow five attempts and are rate-limited. Session tokens are random, stored hashed on the server and expire; signing out revokes the session on that device.',
  },
  {
    title: 'Photos and files',
    body: 'Uploads are limited to JPEG, PNG or WebP images up to 5 MB and 25 megapixels. The service decodes and resizes new uploads and removes image metadata. Other file types are refused.',
  },
  {
    title: 'Keeping and removing data',
    body: 'Delete your account in Account → Delete account in the app, or visit /account-deletion on the FindNearPG website. We verify your password, revoke sessions, remove contact and verification data and uploaded files, and cancel active visit requests. To preserve the other participant’s history, booking receipts remain with your identity removed and owner listings are archived without owner details. The deletion screen reports when file cleanup is complete.',
  },
  {
    title: 'Where it is processed',
    body: 'The app talks to the FindNearPG API over HTTPS. Production data lives in the project’s Postgres database in the region configured for that environment. Support uses the reply address you enter in the form.',
  },
] as const;

export default function PrivacyScreen() {
  return (
    <Screen title="Privacy policy" back testID="privacy-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
          Privacy policy.
        </AppText>
        <AppText muted>Last updated 15 December 2026 · FindNearPG, Bengaluru.</AppText>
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
