import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useAuth } from './auth';
import { Building2, CalendarDays, House, Info, Menu, ShieldCheck, X, Users } from './icons';
import { portalHome, portalLabel } from './portal';
import { SignOutButton } from './SignOutButton';
import { colors, fonts } from './theme';
import { AppText, BrandMark } from './ui';

const adminLinks = [
  ['Overview', '/admin', House],
  ['Owner verification', '/admin?view=owners', Users],
  ['Listing reviews', '/admin?view=reviews', ShieldCheck],
  ['Published listings', '/admin?view=published', Building2],
  ['Support requests', '/admin?view=support', Info],
  ['Decision history', '/admin?view=history', CalendarDays],
] as const;

export function AdminFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const desktop = width >= 1050;
  const dark = '#182944';
  const selected = path === portalHome && view ? path + '?view=' + view : path;
  const go = (target: string) => {
    setExpanded(false);
    if (target !== selected) router.navigate(target as never);
  };
  const menu = (
    <ScrollView style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: 14, gap: 5, flexGrow: 1 }}>
      {adminLinks.map(([label, href, ItemIcon]) => {
        const active = selected === href;
        return (
          <Pressable key={href} accessibilityRole="link" accessibilityState={{ selected: active }}
            onPress={() => go(href)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 12,
              paddingVertical: 8, borderRadius: 9, backgroundColor: active || pressed ? colors.accentSoft : colors.surface,
            })}>
            <ItemIcon color={active ? colors.accent : colors.muted} size={18} />
            <AppText variant="small" bold={active} accent={active} style={{ flex: 1 }}>{label}</AppText>
          </Pressable>
        );
      })}
      <View style={{ flex: 1, minHeight: 18 }} />
      <View style={{ padding: 10, gap: 4, borderTopColor: colors.border, borderTopWidth: 1 }}>
        <AppText bold variant="small">{user?.fullName}</AppText>
        <AppText muted variant="caption" numberOfLines={1}>{user?.email}</AppText>
        <SignOutButton variant="ghost" size="small" />
      </View>
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ minHeight: 68, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: width < 420 ? 12 : 24, gap: width < 420 ? 8 : 18, borderBottomColor: colors.border, borderBottomWidth: 1 }}>
        {user && !desktop && (
          <Pressable accessibilityRole="button" accessibilityLabel="Portal menu" aria-expanded={expanded}
            onPress={() => setExpanded(!expanded)} style={{ minHeight: 44, minWidth: 36, justifyContent: 'center' }}>
            {expanded ? <X size={21} color={dark} /> : <Menu size={21} color={dark} />}
          </Pressable>
        )}
        <Pressable accessibilityRole="link" accessibilityLabel={portalLabel + ' home'}
          onPress={() => go(user ? portalHome : '/auth/sign-in')}>
          <BrandMark compact={width < 550} />
        </Pressable>
        <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: dark, borderRadius: 7,
          paddingHorizontal: 10, paddingVertical: 7, gap: 7 }}>
          {width >= 420 && <ShieldCheck size={16} color="#fff" />}
          <Text style={{ color: '#fff', fontFamily: fonts.strong, fontSize: 13, flexShrink: 1 }}>
            {width < 400 ? 'Admin' : portalLabel}
          </Text>
        </View>
        <View style={{ flex: 1 }} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {user && (desktop || expanded) && (
          <View accessibilityRole="navigation" style={{ width: desktop ? 238 : '100%', borderRightWidth: 1, borderRightColor: colors.border }}>
            {menu}
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0, display: !desktop && expanded && user ? 'none' : 'flex' }}>
          {children}
        </View>
      </View>
    </View>
  );
}
