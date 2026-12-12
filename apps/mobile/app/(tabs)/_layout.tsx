import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../../src/theme';
import { useNotifications } from '../../src/notifications';
import { useLayoutWidth } from '../../src/hooks';
import { House, Search, Heart, CalendarDays, CircleUserRound } from '../../src/icons';

const tabs = [
  ['index', 'Home', House],
  ['search', 'Search', Search],
  ['saved', 'Saved', Heart],
  ['bookings', 'Bookings', CalendarDays],
  ['account', 'Account', CircleUserRound],
] as const;

export default function TabsLayout() {
  const { unread } = useNotifications();
  const { width } = useLayoutWidth();
  const bottom = Math.max(6, useSafeAreaInsets().bottom);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle:
          width >= 900
            ? { display: 'none' }
            : {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                height: 57 + bottom,
                paddingTop: 6,
                paddingBottom: bottom,
              },
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: { fontFamily: fonts.strong, fontSize: width < 360 ? 10 : 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {tabs.map(([name, title, Icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color }) => <Icon size={21} color={color} strokeWidth={1.9} />,
            tabBarBadge: name === 'account' && unread > 0 ? (unread > 9 ? '9+' : unread) : undefined,
            tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent, fontSize: 10 },
          }}
        />
      ))}
    </Tabs>
  );
}
