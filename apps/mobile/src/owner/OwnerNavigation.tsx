import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Building2, CalendarDays, CircleUserRound, House } from '../icons';
import { useNotifications } from '../notifications';
import { colors, fonts } from '../theme';

const destinations = [
  ['Home', '/owner', House],
  ['Listings', '/owner?view=listings', Building2],
  ['Visits', '/owner?view=visits', CalendarDays],
  ['Inbox', '/notifications', Bell],
  ['Account', '/account', CircleUserRound],
] as const;

export function OwnerNavigation({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const { unread } = useNotifications();
  const router = useRouter();
  const { bottom, left, right } = useSafeAreaInsets();
  if (!['/account', '/owner', '/notifications'].includes(path)) return <>{children}</>;
  const selected = path === '/owner' && (view === 'listings' || view === 'visits')
    ? '/owner?view=' + view : path;
  return <View style={{ flex: 1 }}>
    <View style={{ flex: 1 }}>{children}</View>
    <View accessibilityRole="tablist" style={{
      paddingBottom: Math.max(6, bottom), paddingLeft: left, paddingRight: right,
      flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border,
    }}>
      {destinations.map(([label, href, Icon]) => {
        const active = selected === href;
        const color = active ? colors.accent : colors.muted;
        const badge = href === '/notifications' && unread > 0;
        return <Pressable key={href} accessibilityRole="tab" accessibilityState={{ selected: active }}
          accessibilityLabel={badge ? label + ', ' + unread + ' unread' : label}
          onPress={() => { if (!active || view === 'reviews') router.navigate(href as never); }}
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 60, gap: 2, paddingVertical: 5 }}>
          <View style={{ width: 46, height: 29, borderRadius: 16, alignItems: 'center',
            justifyContent: 'center', backgroundColor: active ? colors.accentSoft : 'transparent' }}>
            <Icon size={21} color={color} strokeWidth={active ? 2.3 : 1.9} />
          </View>
          {badge && <View style={{ backgroundColor: colors.accent, width: 8, height: 8, borderRadius: 4, position: 'absolute', top: 8, right: '28%' }} />}
          <Text style={{ fontFamily: fonts.strong, color, fontSize: 11, textAlign: 'center' }}>
            {label}
          </Text>
        </Pressable>;
      })}
    </View>
  </View>;
}
