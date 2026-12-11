import { View } from 'react-native';
import { AppText, Card, Screen } from '../../src/ui';

const SECTIONS = [
  {
    title: 'What FindNearPG does',
    body: 'FindNearPG lists paying-guest accommodation in Bengaluru and connects renters with verified owners. We are not the landlord, we do not collect rent, and a visit request is not a confirmed booking or a tenancy agreement.',
  },
  {
    title: 'Your account',
    body: 'You must be 18 or older and give an email address you control. Keep your password to yourself; we sign you in with a six-digit code by email, and that code is as sensitive as your password. One account per person. Owner accounts are reviewed by our team before a listing goes live.',
  },
  {
    title: 'Listings and accuracy',
    body: 'Rents shown are monthly and exclude the deposit unless a listing says otherwise. Owners are responsible for the accuracy of beds, rent, deposit, food and house rules. The rent and deposit captured when you send a visit request are kept with that request, so later edits do not rewrite your record.',
  },
  {
    title: 'Visits and contact details',
    body: 'Ask for a visit from the listing. The owner accepts or declines. Contact details are shared only after the owner passes verification, and both sides agree to use them only to arrange that visit. Do not publish an owner’s phone number, address or photos anywhere else.',
  },
  {
    title: 'Reviews',
    body: 'Reviews open once an owner marks your visit as completed, and one review is allowed per visit. Write about your own experience. We remove reviews that contain contact details, abuse, or claims about someone’s identity, and we record moderation actions.',
  },
  {
    title: 'Acceptable use',
    body: 'Do not scrape the service, attempt to reach accounts or data that are not yours, upload files that are not photos of the property, or use the support form to send spam. We rate-limit and may suspend accounts that do.',
  },
  {
    title: 'Changes and contact',
    body: 'We may update these terms as the product changes and will note material changes in the app. Questions go through Help and support, or to the address given there.',
  },
] as const;

export default function TermsScreen() {
  return (
    <Screen title="Terms of use" back testID="terms-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
          Terms of use.
        </AppText>
        <AppText muted>Last updated 11 December 2026 · applies to the FindNearPG app.</AppText>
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
