import { SiteFooter } from './renter/SiteFooter';
import { usePathname, useRouter } from 'expo-router';
import { publicPages } from '@findnearpg/shared/src/web-portals.mjs';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  RefreshControl,
  useWindowDimensions,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from 'react-native';
import { colors, fonts, layout, radii, shadow, space, type } from './theme';
import {
  ArrowLeft,
  Bell,
  House,
  Search,
  Heart,
  CalendarDays,
  CircleUserRound,
  Building2,
  Info,
  TriangleAlert,
  CircleCheck,
  CircleAlert,
} from './icons';
import { useNotifications } from './notifications';
import { useReducedMotion } from './hooks';
import { signInPath, useAuth } from './auth';
import { nativeRole, openOwnerSite, portal, portalHome, portalLabel, workspace } from './portal';
import { BrandMark } from './BrandMark';
export { BrandMark } from './BrandMark';
import { OwnerPage } from './owner/OwnerFrame';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import Smartphone from 'lucide-react-native/icons/smartphone';

type TextVariant = keyof typeof type | 'eyebrow' | 'label';

type AppTextProps = {
  children: ReactNode;
  variant?: TextVariant;
  muted?: boolean;
  bold?: boolean;
  center?: boolean;
  accent?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityRole?: 'header' | 'text' | 'summary';
  accessibilityLiveRegion?: 'none' | 'polite' | 'assertive';
  testID?: string;
};

export function AppText({
  children,
  variant = 'body',
  muted,
  bold,
  center,
  accent,
  style,
  numberOfLines,
  accessibilityRole,
  accessibilityLiveRegion,
  testID,
}: AppTextProps) {
  const base = variant === 'eyebrow' || variant === 'label' ? type.caption : type[variant];
  const title = ['display', 'title', 'subtitle'].includes(variant);
  const override: TextStyle = {};
  if (variant === 'eyebrow') {
    Object.assign(override, {
      textTransform: 'uppercase',
      letterSpacing: 1.4,
      color: colors.accentPressed,
      fontFamily: fonts.strong,
    });
  }
  if (variant === 'label') {
    Object.assign(override, {
      letterSpacing: 0,
      fontFamily: fonts.strong,
      color: colors.text,
    });
  }
  return (
    <Text
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLiveRegion={accessibilityLiveRegion}
      numberOfLines={numberOfLines}
      style={[
        {
          fontSize: base.fontSize,
          lineHeight: base.lineHeight,
          letterSpacing: 'letterSpacing' in base ? base.letterSpacing : undefined,
          color: accent ? colors.accent : muted ? colors.muted : colors.text,
          fontFamily: title ? fonts.display : bold ? fonts.strong : fonts.text,
        },
        center ? { textAlign: 'center' } : null,
        override,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const webFocusRing = {
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineColor: colors.accent,
  outlineOffset: 2,
} as unknown as ViewStyle;

export function focusRing(focused: boolean): ViewStyle | null {
  if (!focused) return null;
  if (Platform.OS === 'web') return webFocusRing;
  return { borderColor: colors.accent, borderWidth: 2 } as ViewStyle;
}

type ButtonProps = {
  icon?: ReactNode;
  iconOnly?: boolean;
  expanded?: boolean;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'regular' | 'small';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

export function Button({
  icon,
  iconOnly,
  expanded,
  label,
  accessibilityLabel = label,
  onPress,
  variant = 'primary',
  size = 'regular',
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isDisabled = disabled || loading;
  const palette =
    variant === 'primary'
      ? { bg: colors.accent, border: colors.accent, text: colors.onAccent }
      : variant === 'secondary'
        ? { bg: colors.surface, border: colors.borderStrong, text: colors.text }
        : variant === 'danger'
          ? { bg: colors.surface, border: colors.danger, text: colors.danger }
          : { bg: 'transparent', border: 'transparent', text: colors.accent };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      aria-busy={loading}
      aria-expanded={expanded}
      accessibilityState={{ disabled: isDisabled, busy: loading, expanded }}
      disabled={isDisabled}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { gap: 8, flexShrink: 1 },
        size === 'small' ? styles.buttonSmall : null,
        iconOnly ? { paddingHorizontal: 10, minWidth: 44 } : null,
        fullWidth ? { alignSelf: 'stretch' } : null,
        {
          backgroundColor: !isDisabled && (pressed || hovered)
            ? variant === 'primary' ? colors.accentPressed : colors.surfaceAlt
            : palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.55 : 1,
          transform: pressed ? [{ scale: 0.995 }] : undefined,
        },
        focusRing(focused),
      ]}
    >
      {!loading && icon}
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.onAccent : colors.accent}
        />
      ) : iconOnly ? null : (
        <Text
          style={{
            color: palette.text,
            fontFamily: fonts.strong,
            flexShrink: 1,
            textAlign: 'center',
            fontSize: size === 'small' ? 14 : 16,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  accessibilityHint?: string;
};

export function ConfirmButton({ confirmLabel, ...props }: ButtonProps & { confirmLabel: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) return <Button {...props} onPress={() => setConfirming(true)} />;
  return (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <Button
        {...props}
        label={confirmLabel}
        onPress={() => {
          setConfirming(false);
          props.onPress();
        }}
      />
      <Button size="small" label="Go back" variant="secondary" onPress={() => setConfirming(false)} />
    </View>
  );
}

export function Chip({ label, selected = false, onPress, accessibilityHint }: ChipProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={selected}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
        focusRing(focused),
      ]}
    >
      <Text
        style={{
          color: selected ? colors.accentPressed : colors.text,

          fontFamily: selected ? fonts.strong : fonts.medium,
          fontSize: 14,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

type SegmentOption<T extends string> = { label: string; value: T };

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment,
              {
                backgroundColor: selected ? colors.accent : colors.surface,
                borderColor: selected ? colors.accent : colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              style={{
                color: selected ? colors.onAccent : colors.text,
                fontSize: 14,

                textAlign: 'center',
                fontFamily: selected ? fonts.strong : fonts.medium,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const palette = {
    neutral: { bg: colors.surfaceAlt, fg: colors.muted },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    accent: { bg: colors.accentSoft, fg: colors.accentPressed },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={{ color: palette.fg, fontSize: 12, fontFamily: fonts.strong }}>{label}</Text>
    </View>
  );
}

export function Card({
  children,
  style,
  tone = 'surface',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'alt';
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tone === 'surface' ? colors.surface : colors.surfaceAlt,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Notice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const palette = {
    info: { bg: colors.infoSoft, border: colors.border, fg: colors.info },
    success: { bg: colors.successSoft, border: '#B7D2C1', fg: colors.success },
    warning: { bg: colors.warningSoft, border: '#E4CF9B', fg: colors.warning },
    danger: { bg: colors.dangerSoft, border: '#E7BDB6', fg: colors.danger },
  }[tone];
  const Icon = { info: Info, warning: TriangleAlert, success: CircleCheck, danger: CircleAlert }[tone];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: palette.bg, borderColor: palette.border }]}
    >
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Icon size={18} color={palette.fg} />
        <View style={{ flex: 1, gap: 5 }}>
          {title ? (
            <Text style={{ color: palette.fg, fontFamily: fonts.strong, fontSize: 14 }}>{title}</Text>
          ) : null}
          {Array.isArray(children) || typeof children !== 'object' ? (
            <Text style={{ color: palette.fg, fontFamily: fonts.text, fontSize: 14, lineHeight: 21 }}>
              {children}
            </Text>
          ) : (
            children
          )}
          {action}
        </View>
      </View>
    </View>
  );
}

type FieldProps = TextInputProps & {
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
};

export function Field({ label, hint, error, required, style, inputRef, ...inputProps }: FieldProps) {
  const [revealed, setRevealed] = useState(false);
  const VisibilityIcon = revealed ? EyeOff : Eye;
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text
        style={{
          fontSize: 14,
          fontFamily: fonts.strong,
          color: colors.text,
          letterSpacing: 0.2,
        }}
      >
        {label}
        {required ? <Text style={{ color: colors.accent }}> *</Text> : null}
      </Text>
      {hint ? <Text style={{ fontSize: 12.5, color: colors.muted }}>{hint}</Text> : null}
      <View style={{ justifyContent: 'center' }}>
        <TextInput
          {...inputProps}
          ref={inputRef}
          secureTextEntry={inputProps.secureTextEntry && !revealed}
          autoCapitalize={inputProps.secureTextEntry ? 'none' : inputProps.autoCapitalize}
          autoCorrect={inputProps.secureTextEntry ? false : inputProps.autoCorrect}
          spellCheck={inputProps.secureTextEntry ? false : inputProps.spellCheck}
          accessibilityLabel={label}
          aria-invalid={!!error}
          placeholderTextColor={colors.muted}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
          style={[
            styles.input,
            style,
            inputProps.secureTextEntry && { paddingRight: 54 },
            focused ? { borderColor: colors.accent } : null,
            focusRing(focused),
            error ? { borderColor: colors.danger } : null,
            inputProps.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null,
          ]}
        />
        {inputProps.secureTextEntry && (
          <View style={{ position: 'absolute', right: 3 }}>
            <Button
              iconOnly
              size="small"
              variant="ghost"
              label={(revealed ? 'Hide ' : 'Show ') + label.toLowerCase()}
              disabled={inputProps.editable === false}
              icon={<VisibilityIcon size={19} color={colors.muted} />}
              onPress={() => setRevealed(value => !value)}
            />
          </View>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={{ fontSize: 13, color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function SessionExpiredNotice() {
  const router = useRouter();
  const pathname = usePathname();
  const { expired, dismissExpired } = useAuth();
  if (!expired) return null;
  if (pathname.startsWith('/auth')) return null;
  const returnTo = pathname || '/';
  return (
    <Notice
      tone="warning"
      title="Your session ended"
      action={
        <Button
          label="Sign in again"
          size="small"
          onPress={() => router.push(signInPath(returnTo, 'expired'))}
        />
      }
    >
      <View style={{ gap: 2 }}>
        <Text style={{ color: colors.text, fontSize: 14 }}>
          Sign in again to carry on from this page.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={dismissExpired}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, alignSelf: 'flex-start' })}
        >
          <Text style={{ color: colors.muted, fontSize: 13, textDecorationLine: 'underline' }}>
            Keep browsing signed out
          </Text>
        </Pressable>
      </View>
    </Notice>
  );
}

export function Screen({
  wide = false,
  bleed = false,
  children,
  title,
  back = false,
  actions,
  scroll = true,
  onRefresh,
  refreshing = false,
  testID,
}: {
  children: ReactNode;
  title?: string;
  back?: boolean;
  actions?: ReactNode;
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  wide?: boolean;
  bleed?: boolean;
  testID?: string;
}) {
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  const path = usePathname();
  const { width } = useWindowDimensions();
  const desktop = width >= 900;
  const renter = nativeRole === 'tenant';
  const renterTab = renter && !back && ['/', '/search', '/saved', '/bookings', '/account'].includes(path);
  const maxWidth = wide
    ? layout.maxWidth
    : path.startsWith('/auth') || path === '/account'
      ? layout.form
      : layout.reading;
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && (portal !== 'owner' || path.startsWith('/auth/'))) {
      document.title = ((portal === 'tenant' && publicPages.get(path)?.title) || title || (workspace ? 'Sign in' : 'Paying guest rooms in Bengaluru')) +
        ' | FindNearPG' + (workspace ? ' ' + portalLabel : '');
    }
  }, [title, path]);
  if (portal === 'owner') {
    return (
      <OwnerPage back={back} title={title} wide={wide} testID={testID}>
        <SessionExpiredNotice />
        {children}
      </OwnerPage>
    );
  }
  const content = (
    <View
      style={[
        styles.content,
        { maxWidth, paddingHorizontal: width < 380 ? 14 : layout.gutter },
        renter && { paddingHorizontal: width < 360 ? 12 : space.md, paddingTop: renterTab ? 6 : 8, gap: 14 },
        portal === 'tenant' && { paddingBottom: space.xxxl },
        path === '/auth/sign-in' && { maxWidth: 520, paddingTop: desktop ? 44 : space.md, gap: space.sm },
        bleed && { backgroundColor: colors.surface, maxWidth: '100%', paddingHorizontal: 0, paddingTop: 0, gap: 0 },
      ]}
    >
      {(title || back) && !renterTab && !(workspace && path === portalHome) ? (
        <View style={styles.bar}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onPress={() => (router.canGoBack() ? router.back() : router.replace(portalHome))}
              style={({ pressed }) => [
                styles.backButton,
                { borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                focusRing(focused),
              ]}
            >
              <ArrowLeft size={19} color={colors.heading} />
            </Pressable>
          ) : null}
          {(renter || (portal === 'tenant' && !desktop)) && path.startsWith('/auth/') ? <BrandMark compact /> : title ? (
            <AppText variant="label" style={{ flexShrink: 1 }} numberOfLines={1}>
              {title}
            </AppText>
          ) : null}
          <View style={{ flex: 1 }} />
          {actions}
        </View>
      ) : null}
      {nativeRole === 'owner' && (path === '/owner' || path === '/account') && (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <BrandMark compact /><Badge label="Owner" tone="accent" />
        </View>
      )}
      <SessionExpiredNotice />
      {children}
    </View>
  );

  return (
    <SafeAreaView
      style={styles.safe}
      edges={back ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
      testID={testID}
    >
      {renterTab && <RenterToolbar title={title} home={path === '/'} />}
      {portal === 'tenant' && (desktop || bleed) ? <Header desktop={desktop} /> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, portal === 'admin' && path === '/auth/sign-in' && { justifyContent: 'center' }, portal === 'tenant' && { paddingBottom: 0 }, renter && { paddingBottom: space.md }]}
            keyboardDismissMode={nativeRole ? 'on-drag' : 'none'}
            refreshControl={nativeRole && onRefresh ? (
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
                colors={[colors.accent]} tintColor={colors.accent} />
            ) : undefined}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={Platform.OS === 'web'}
          >
            {content}
            {portal === 'tenant' && <SiteFooter />}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{content}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RenterToolbar({ title, home }: { title?: string; home: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const { unread } = useNotifications();
  return (
    <View style={styles.renterBar}>
      <View style={{ flex: 1 }}>
        {home ? <BrandMark compact /> : <AppText variant="title" accessibilityRole="header">{title}</AppText>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        onPress={() => router.push(user ? '/notifications' : signInPath('/notifications'))}
        style={({ pressed }) => [styles.bell, pressed && { backgroundColor: colors.accentSoft }]}
      >
        <Bell size={21} color={colors.heading} />
        {unread > 0 && <View style={styles.unread} />}
      </Pressable>
    </View>
  );
}

const destinations = [
  ['Home', '/', House],
  ['Search', '/search', Search],
  ['Saved', '/saved', Heart],
  ['Bookings', '/bookings', CalendarDays],
] as const;
function Header({ desktop }: { desktop: boolean }) {
  const { user } = useAuth();
  const { unread } = useNotifications();
  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();
  return (
    <View
      style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: layout.maxWidth,
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: desktop ? 76 : 64,
          paddingHorizontal: width < 380 ? 14 : 20,
        }}
      >
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="FindNearPG home"
          onPress={() => router.navigate('/')}
        >
          <BrandMark compact={!desktop} />
        </Pressable>
        {desktop && (
          <View
            accessibilityRole="navigation"
            style={{ flexDirection: 'row', gap: width > 1080 ? 28 : 14 }}
          >
            {destinations.map(([label, path, Icon]) => {
              const active = pathname === path;
              return (
                <Pressable
                  key={path}
                  accessibilityRole="link"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: active }}
                  onPress={() => router.navigate(path)}
                  style={({ pressed }) => ({
                    minHeight: 76,
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: 7,
                    paddingTop: 3,
                    borderBottomWidth: 3,
                    borderBottomColor: active ? colors.accent : 'transparent',
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Icon size={18} color={active ? colors.accent : colors.muted} strokeWidth={1.9} />
                  <AppText variant="small" bold accent={active}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: width > 1024 ? 22 : 10 }}>
          {pathname === '/' && portal === 'tenant' && (
            <Pressable accessibilityRole="button" accessibilityLabel="Mobile apps for Android and iOS"
              onPress={() => {
                const section = document.getElementById('mobile-apps');
                section?.focus({ preventScroll: true });
                section?.scrollIntoView({ block: 'center' });
              }}
              style={{ minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center',
                justifyContent: 'center', gap: 5 }}>
              <Smartphone size={18} color={colors.heading} />
              {width >= 380 && (!desktop || width > 1024) && <AppText variant="small" bold>{width < 500 ? 'Apps' : 'Mobile apps'}</AppText>}
            </Pressable>
          )}
          {portal === 'tenant' && <Pressable
            accessibilityRole="button"
            onPress={openOwnerSite}
            style={{ alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 44 }}
          >
            {width > 355 && <Building2 size={17} color={colors.accent} />}
            <AppText bold accent variant="small">List your PG</AppText>
          </Pressable>}
          {desktop && (
            <Button
              variant={user ? 'secondary' : 'primary'}
              size="small"
              label={user ? 'Account' + (unread ? ' (' + unread + ')' : '') : 'Sign in'}
              icon={<CircleUserRound size={18} color={user ? colors.text : colors.onAccent} />}
              onPress={() => router.push(user ? '/account' : '/auth/sign-in')}
            />
          )}
        </View>
      </View>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: nativeRole === 'tenant' ? space.xs : space.lg }} />;
}

export function Skeleton({
  height = 16,
  width = '100%',
  radius = radii.sm,
}: {
  height?: number;
  width?: number | `${number}%`;
  radius?: number;
}) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    if (reduced) {
      pulse.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, width, borderRadius: radius, backgroundColor: colors.surfaceAlt, opacity: pulse }}
    />
  );
}

export function LoadingList({ rows = 3, label = 'Loading listings', layout = 'listing' }: {
  rows?: number;
  label?: string;
  layout?: 'listing' | 'rows' | 'form' | 'summary';
}) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ gap: space.sm }}
    >
      {layout === 'summary' && (
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          {[0, 1, 2, 3].map(index => (
            <View key={index} style={{ flexBasis: 132, flexGrow: 1 }}>
              <Skeleton height={88} radius={radii.md} />
            </View>
          ))}
        </View>
      )}
      {Array.from({ length: rows }).map((_, index) => (
        <Card key={index} style={{ gap: 12 }}>
          {layout === 'listing' && <Skeleton height={112} radius={radii.sm} />}
          <Skeleton height={18} width="70%" />
          {layout === 'form' ? <Skeleton height={48} radius={radii.sm} /> : <Skeleton height={14} width="45%" />}
        </Card>
      ))}
    </View>
  );
}

export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.stateBlock}>
      <AppText variant="subtitle">{title}</AppText>
      <AppText muted>{body}</AppText>
      {actionLabel && onAction ? (
        <View style={{ alignSelf: 'flex-start', marginTop: space.sm }}>
          <Button label={actionLabel} onPress={onAction} variant="secondary" size="small" />
        </View>
      ) : null}
    </View>
  );
}

export function ErrorState({
  title = 'We could not load this',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.stateBlock} accessibilityRole="alert">
      <AppText variant="subtitle">{title}</AppText>
      <AppText muted>{message}</AppText>
      <View style={{ alignSelf: 'flex-start', marginTop: space.sm }}>
        <Button label="Try again" onPress={onRetry} variant="secondary" size="small" />
      </View>
    </View>
  );
}

export function SectionHeading({
  title,
  action,
  description,
}: {
  title: string;
  action?: ReactNode;
  description?: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </AppText>
        {action}
      </View>
      {description ? <AppText muted>{description}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  renterBar: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56,
    paddingLeft: space.md, paddingRight: space.sm, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center',
  },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  unread: {
    width: 11, height: 11, position: 'absolute', top: 8, right: 10, borderRadius: 6,
    backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bg,
  },
  scrollContent: { paddingBottom: space.xxxl, flexGrow: 1 },
  content: {
    width: '100%',

    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    paddingTop: space.lg,
    gap: space.lg,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  button: {
    minHeight: layout.touch,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonSmall: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 14 },
  chip: {
    maxWidth: '100%',
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmented: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    padding: 4,
    borderRadius: radii.md,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: space.md,
    gap: space.sm,
    ...shadow.card,
  },
  notice: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: space.md,
    gap: 2,
  },
  input: {
    minHeight: layout.touch,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
    fontFamily: fonts.text,
  },
  stateBlock: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.xs,
  },
});
