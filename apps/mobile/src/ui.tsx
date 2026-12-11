import { usePathname, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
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
import { useReducedMotion } from './hooks';
import { signInPath, useAuth } from './auth';

type TextVariant = keyof typeof type | 'eyebrow' | 'label';

type AppTextProps = {
  children: ReactNode;
  variant?: TextVariant;
  serif?: boolean;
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
  serif,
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
  const useSerif =
    serif ?? (variant === 'display' || variant === 'title' || variant === 'subtitle');
  const override: TextStyle = {};
  if (variant === 'eyebrow') {
    Object.assign(override, {
      textTransform: 'uppercase',
      letterSpacing: 1.4,
      fontWeight: '700',
      color: colors.accentPressed,
      fontFamily: fonts.text,
    });
  }
  if (variant === 'label') {
    Object.assign(override, {
      letterSpacing: 0.6,
      fontWeight: '600',
      fontFamily: fonts.text,
      color: colors.muted,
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
          fontFamily: useSerif ? fonts.display : fonts.text,
          fontWeight: bold ? '700' : variant === 'title' || variant === 'display' ? '600' : '400',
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
  label: string;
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
  label,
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
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'small' ? styles.buttonSmall : null,
        fullWidth ? { alignSelf: 'stretch' } : null,
        {
          backgroundColor: pressed && variant === 'primary' ? colors.accentPressed : palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.55 : 1,
          transform: pressed ? [{ scale: 0.995 }] : undefined,
        },
        focusRing(focused),
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? colors.onAccent : colors.accent} />
      ) : (
        <Text
          style={{
            color: palette.text,
            fontFamily: fonts.text,
            fontWeight: '600',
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

export function Chip({ label, selected = false, onPress, accessibilityHint }: ChipProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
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
          fontWeight: selected ? '700' : '500',
          fontFamily: fonts.text,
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
                fontWeight: selected ? '700' : '500',
                textAlign: 'center',
                fontFamily: fonts.text,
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
      <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 }}>
        {label}
      </Text>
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
    info: { bg: colors.surfaceAlt, border: colors.border, fg: colors.text },
    success: { bg: colors.successSoft, border: '#B7D2C1', fg: colors.success },
    warning: { bg: colors.warningSoft, border: '#E4CF9B', fg: colors.warning },
    danger: { bg: colors.dangerSoft, border: '#E7BDB6', fg: colors.danger },
  }[tone];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: palette.bg, borderColor: palette.border }]}
    >
      {title ? (
        <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 14, marginBottom: 2 }}>
          {title}
        </Text>
      ) : null}
      <Text style={{ color: palette.fg, fontSize: 14, lineHeight: 20 }}>{children}</Text>
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}

type FieldProps = TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
};

export function Field({ label, hint, error, required, style, ...inputProps }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text
        style={{
          fontSize: 13,
          fontWeight: '600',
          color: colors.text,
          letterSpacing: 0.2,
        }}
      >
        {label}
        {required ? <Text style={{ color: colors.accent }}> *</Text> : null}
      </Text>
      {hint ? <Text style={{ fontSize: 12.5, color: colors.muted }}>{hint}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        onFocus={(event) => {
          setFocused(true);
          inputProps.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          inputProps.onBlur?.(event);
        }}
        {...inputProps}
        style={[
          styles.input,
          style,
          focused ? { borderColor: colors.accent } : null,
          focusRing(focused),
          error ? { borderColor: colors.danger } : null,
          inputProps.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null,
        ]}
      />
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
  children,
  title,
  back = false,
  actions,
  scroll = true,
  testID,
}: {
  children: ReactNode;
  title?: string;
  back?: boolean;
  actions?: ReactNode;
  scroll?: boolean;
  testID?: string;
}) {
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  const content = (
    <View style={styles.content}>
      {title || back ? (
        <View style={styles.bar}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={({ pressed }) => [
                styles.backButton,
                { borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                focusRing(focused),
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 18, lineHeight: 20 }}>‹</Text>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>Back</Text>
            </Pressable>
          ) : null}
          {title ? (
            <AppText variant="label" style={{ flexShrink: 1 }} numberOfLines={1}>
              {title}
            </AppText>
          ) : null}
          <View style={{ flex: 1 }} />
          {actions}
        </View>
      ) : null}
      <SessionExpiredNotice />
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']} testID={testID}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{content}</View>
      )}
    </SafeAreaView>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: fonts.display,
          fontSize: compact ? 20 : 22,
          fontWeight: '700',
          color: colors.heading,
          letterSpacing: -0.3,
        }}
      >
        FindNearPG
      </Text>
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: colors.accent,
          transform: [{ translateY: -2 }],
        }}
      />
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: space.lg }} />;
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

export function LoadingList({ rows = 3 }: { rows?: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading listings"
      style={{ gap: space.sm }}
    >
      <Text style={{ color: colors.muted, fontSize: 13 }}>Loading PGs…</Text>
      {Array.from({ length: rows }).map((_, index) => (
        <Card key={index} style={{ gap: 12 }}>
          <Skeleton height={112} radius={radii.sm} />
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="45%" />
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
        <View style={{ marginTop: space.sm }}>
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
    <View style={styles.stateBlock}>
      <AppText variant="subtitle">{title}</AppText>
      <AppText muted>{message}</AppText>
      <View style={{ marginTop: space.sm }}>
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
  scrollContent: { paddingBottom: space.xxxl, flexGrow: 1 },
  content: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    paddingTop: space.md,
    gap: space.lg,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  button: {
    minHeight: layout.touch,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonSmall: { minHeight: 40, paddingVertical: 8, paddingHorizontal: 14 },
  chip: {
    minHeight: 40,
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
    minHeight: 40,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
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
