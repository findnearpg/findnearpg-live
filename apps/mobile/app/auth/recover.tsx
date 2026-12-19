import { useLocalSearchParams, useRouter } from 'expo-router';
import { passwordRecoverySchema } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage, retryAfterSeconds } from '../../src/api';
import { returnPath, useAuth } from '../../src/auth';
import { codeFailure, useCooldown } from '../../src/hooks';
import { space } from '../../src/theme';
import { nativeRole, portal, workspace } from '../../src/portal';
import { adminRecovery, clearAdminRecovery } from '../../src/admin-recovery';
import { AppText, BrandMark, Button, Card, Field, Notice, Screen } from '../../src/ui';

export default function RecoverScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; next?: string }>();
  const proof = portal === 'admin' ? adminRecovery() : undefined;
  const next = returnPath(params.next);
  const { recover } = useAuth();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState(proof?.email ?? (typeof params.email === 'string' ? params.email : ''));
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [codeExpired, setCodeExpired] = useState(false);
  const cooldown = useCooldown();

  const request = async () => {
    setError(null);
    setCodeExpired(false);
    if (!email.trim()) {
      setError('Enter the email on your account.');
      return;
    }
    setBusy(true);
    try {
      const result = await endpoints.requestOtp(email.trim(), 'password_reset');
      cooldown.start(result.resendAfterSeconds ?? 30);
      setNotice(
        `If an account exists for ${email.trim()}, a reset code is on its way. Codes expire in ten minutes.`,
      );
      setStep('reset');
    } catch (caught) {
      const wait = retryAfterSeconds(caught, 0);
      if (wait > 0) {
        cooldown.start(wait);
        setStep('reset');
        setError(`A reset code went out moments ago. Use it, or resend in ${wait}s.`);
      } else {
        setError(errorMessage(caught));
      }
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    setError(null);
    setCodeExpired(false);
    const parsed = passwordRecoverySchema.safeParse({
      email: email.trim(),
      code: code.trim(),
      password,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the code and password.');
      return;
    }
    setBusy(true);
    try {
      const user = await recover(parsed.data.email, parsed.data.code, parsed.data.password, proof?.challenge);
      clearAdminRecovery();
      const destination = next ?? (user.role === 'owner' ? '/owner' : user.role === 'admin' ? '/admin' : '/account');
      router.replace(destination as never);
    } catch (caught) {
      const issue = codeFailure(caught);
      setCodeExpired(issue === 'expired');
      if (issue === 'expired') setCode('');
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (portal === 'admin' && !proof) return (
    <Screen title="Reset password" back>
      <Notice tone="info">Verify your Google account before resetting the administrator password.</Notice>
      <Button label="Return to sign in" onPress={() => router.replace('/auth/sign-in')} />
    </Screen>
  );

  const resendLabel =
    cooldown.seconds > 0 ? `Send a new code in ${cooldown.seconds}s` : 'Send a new code';

  return (
    <Screen title="Reset password" back testID="recover-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        {!workspace && nativeRole !== 'tenant' && <BrandMark />}
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {step === 'request' ? 'Forgot your password?' : 'Choose a new password.'}
        </AppText>
        <AppText muted>
          {step === 'request'
            ? 'Enter your account email. We send a 6-digit reset code that expires in ten minutes.'
            : `Enter the code sent to ${email} and a new password. You will be signed in after this.`}
        </AppText>
      </View>

      <Card style={{ gap: space.md, padding: space.lg }}>
        {step === 'request' ? (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              onSubmitEditing={request}
              error={error}
              required
            />
            <Button label={busy ? 'Sending…' : 'Send reset code'} onPress={request} loading={busy} />
          </>
        ) : (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <Field
              label="6-digit reset code"
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              required
            />
            <Field
              label="New password"
              hint="At least 8 characters."
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              required
            />
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button
              label={busy ? 'Updating…' : 'Update password and sign in'}
              onPress={resetPassword}
              loading={busy}
            />
            <Button
              label={resendLabel}
              variant="secondary"
              onPress={request}
              disabled={cooldown.seconds > 0}
            />
          </>
        )}
        {codeExpired ? (
          <Notice tone="warning" title="That code expired">
            Reset codes last ten minutes. Send a new one and enter it here.
          </Notice>
        ) : null}
        {notice ? <Notice tone="info">{notice}</Notice> : null}
      </Card>

      <Button
        label="Back to sign in"
        variant="ghost"
        onPress={() => router.replace('/auth/sign-in' as never)}
      />
      <View style={{ height: space.sm }} />
      <AppText muted center style={{ fontSize: 12.5 }}>
        Reset codes work once and expire after ten minutes. If the code has expired, request a new one.
      </AppText>
    </Screen>
  );
}
