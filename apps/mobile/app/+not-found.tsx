import { useIsFocused, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { portalHome } from '../src/portal';
import { AppText, Button, Screen } from '../src/ui';

export default function MissingPage() {
  const focused = useIsFocused();
  const router = useRouter();
  useEffect(() => {
    if (!focused || Platform.OS !== 'web') return;
    document.title = 'Page not found | FindNearPG';
    for (const selector of ['link[rel="canonical"]', 'meta[property="og:url"]']) {
      document.querySelector(selector)?.remove();
    }
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex,nofollow');
    document.querySelector('meta[name="description"]')?.setAttribute('content', 'Return to your FindNearPG portal to continue.');
  }, [focused]);
  return (
    <Screen>
      <View style={{ gap: 12, alignItems: 'flex-start' }}>
        <AppText variant="title" accessibilityRole="header">Page not found</AppText>
        <AppText>The address may have changed. Return to the homepage to continue.</AppText>
        <Button label="Return to homepage" onPress={() => router.replace(portalHome)} />
      </View>
    </Screen>
  );
}
