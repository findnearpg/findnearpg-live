import { useLocalSearchParams, useRouter } from 'expo-router';
import { signUpSchema } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { space } from '../../src/theme';
import {
  AppText,
  BrandMark,
  Button,
  Card,
  Field,
  Notice,
  Screen,
  Segmented,
} from '../../src/ui';

type Role = 'tenant' | 'owner';

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string; next?: string }>();
  const next = typeof params.next === 'string' && params.next.startsWith('/') ? params.next : null;
  const { signUp } = useAuth();

  const [role, setRole] = useState<Role>(params.role === 'owner' ? 'owner' : 'tenant');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    const parsed = signUpSchema.safeParse({ fullName, email, password, role });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await signUp(parsed.data);
      const query = new URLSearchParams({ email: result.email });
      if (next) query.set('next', next);
      query.set('role', role);
      router.push(`/auth/verify?${query.toString()}` as never);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const signInPathParams = next ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <Screen title="Create account" back testID="sign-up-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        <BrandMark />
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {role === 'owner' ? 'List your PG on FindNearPG.' : 'Start with a shortlist.'}
        </AppText>
        <AppText muted>
          {role === 'owner'
            ? 'Create an owner account, then add your PG and verification details. Our team reviews every listing.'
            : 'Create an account to save PGs and request visits. You can search without one.'}
        </AppText>
      </View>

      <Card style={{ gap: space.md, padding: space.lg }}>
        <View style={{ gap: 6 }}>
          <AppText variant="label">I am creating this account to</AppText>
          <Segmented
            label="Account type"
            options={[
              { label: 'Find a PG', value: 'tenant' },
              { label: 'List a PG', value: 'owner' },
            ]}
            value={role}
            onChange={(value) => setRole(value)}
          />
        </View>
        <Field
          label="Full name"
          placeholder="Meera Raghavan"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          error={errors.fullName}
          required
        />
        <Field
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          error={errors.email}
          required
        />
        <Field
          label="Password"
          hint="At least 8 characters."
          placeholder="Choose a password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          error={errors.password}
          required
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={busy ? 'Creating account…' : 'Create account'} onPress={submit} loading={busy} />
        <AppText muted style={{ fontSize: 12.5 }}>
          We email a 6-digit code to confirm your address. Codes expire after ten minutes.
        </AppText>
      </Card>

      <Button
        label="I already have an account"
        variant="secondary"
        onPress={() => router.push(`/auth/sign-in${signInPathParams}` as never)}
      />
      <AppText muted center style={{ fontSize: 12.5 }}>
        By continuing you agree to keep contact details of owners and renters private.
      </AppText>
    </Screen>
  );
}
