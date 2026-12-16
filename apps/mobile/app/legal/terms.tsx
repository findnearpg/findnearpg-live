import { View } from 'react-native';
import { AppText, Card, Screen } from '../../src/ui';
import { terms as policy } from '@findnearpg/shared/src/policies.mjs';

export default function TermsScreen() {
  return (
    <Screen title="Terms of use" back testID="terms-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
          Terms of use.
        </AppText>
        <AppText muted>{policy.updated}</AppText>
      </View>
      {policy.sections.map((section) => (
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
