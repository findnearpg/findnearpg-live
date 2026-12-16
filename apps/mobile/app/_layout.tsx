import { useFonts } from 'expo-font';
import { brandFonts } from '../src/brand-fonts';
import { useReducedMotion } from '../src/hooks';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/auth';
import { NotificationsProvider } from '../src/notifications';
import { SearchProvider } from '../src/search-state';
import { colors } from '../src/theme';
import { PortalGuard } from '../src/PortalGuard';

export default function RootLayout() {
  const [loaded, error] = useFonts(brandFonts);
  const reduced = useReducedMotion();
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NotificationsProvider>
          <SearchProvider>
            <StatusBar style="dark" />
            <Stack
              screenLayout={({ children, route }) => <PortalGuard missing={route.name === '+not-found'}>{children}</PortalGuard>}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: reduced ? 'none' : 'fade',
              }}
            />
          </SearchProvider>
        </NotificationsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
