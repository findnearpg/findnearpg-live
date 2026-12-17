import { useLocalSearchParams, useRouter } from 'expo-router';
import { signUpSchema } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiError, errorMessage } from '../../src/api';
import { GoogleSignIn } from '../../src/GoogleSignIn';
import { returnPath, useAuth } from '../../src/auth';
import { space } from '../../src/theme';
import { nativeRole, audience, legacyWebApi, portal } from '../../src/portal';
import { AppText, BrandMark, Button, Card, Field, Notice, Screen } from '../../src/ui';

type Role = 'tenant' | 'owner';

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string; next?: string }>();
  const next = returnPath(params.next);
  const { signUp } = useAuth();

  const role: Role = audience === 'owner' ? 'owner' : 'tenant';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const openVerification = (address: string, unconfirmed = false) => {
    const query = new URLSearchParams({ email: address });
    if (next) query.set('next', next);
    if (unconfirmed) query.set('delivery', 'unconfirmed');
    setPassword('');
    router.push(`/auth/verify?${query.toString()}` as never);
  };

  const submit = async () => {
    if (busy || googleBusy) return;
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
      openVerification(result.email);
    } catch (caught) {
      // Only this response confirms the signup committed before delivery failed.
      if (caught instanceof ApiError && caught.code === 'mail_unconfirmed') {
        openVerification(parsed.data.email, true);
        return;
      }
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const signInPathParams = next ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <Screen title="Create account" back testID="sign-up-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        {portal !== 'owner' && nativeRole !== 'tenant' && <BrandMark />}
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
        {!legacyWebApi && <GoogleSignIn next={next} disabled={busy} busy={googleBusy} setBusy={setGoogleBusy} />}
        <Field
          label="Full name"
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
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          error={errors.password}
          required
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={busy ? 'Creating account…' : 'Create account'} onPress={submit} loading={busy} disabled={googleBusy} />
        <AppText muted style={{ fontSize: 12.5 }}>
          For email signup, we send a 6-digit code that expires after ten minutes.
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
