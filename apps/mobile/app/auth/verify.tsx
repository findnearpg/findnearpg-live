import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage, retryAfterSeconds } from '../../src/api';
import { returnPath, useAuth } from '../../src/auth';
import { codeFailure, useCooldown, useQuery } from '../../src/hooks';
import { space } from '../../src/theme';
import { nativeRole, workspace } from '../../src/portal';
import { AppText, BrandMark, Button, Card, Chip, Field, Notice, Screen } from '../../src/ui';

export default function VerifyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; next?: string; role?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  const next = returnPath(params.next);
  const { verify } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState<string | null>(null);
  const [outboxMessage, setOutboxMessage] = useState<string | null>(null);
  const [codeIssue, setCodeIssue] = useState<'expired' | 'wrong_code' | null>(null);
  const cooldown = useCooldown();

  const outbox = useQuery(
    (signal) =>
      process.env.EXPO_PUBLIC_APP_ENV === 'local' && email
        ? endpoints.devOutbox(email, signal)
        : Promise.resolve({ items: [] }),
    [email],
  );

  const latestCode = outbox.data?.items?.flatMap((item) => item.body.match(/\b\d{6}\b/g) ?? []).at(0);

  const submit = async () => {
    setError(null);
    setCodeIssue(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setBusy(true);
    try {
      const user = await verify(email, code.trim());
      const destination = next ?? (user.role === 'owner' ? '/owner' : '/account');
      router.replace(destination as never);
    } catch (caught) {
      const issue = codeFailure(caught);
      setCodeIssue(issue);
      setError(errorMessage(caught));
      if (issue === 'expired') setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setResent(null);
    setCodeIssue(null);
    try {
      const result = await endpoints.requestOtp(email, 'signup_verify');
      cooldown.start(result.resendAfterSeconds ?? 30);
      setResent(`New code sent to ${email}. The previous one no longer works.`);
      outbox.reload();
    } catch (caught) {
      const wait = retryAfterSeconds(caught, 0);
      if (wait > 0) {
        cooldown.start(wait);
        setResent(null);
        setError(`A code went out a moment ago. You can send another in ${wait}s.`);
      } else {
        setError(errorMessage(caught));
      }
    }
  };

  const resendLabel =
    cooldown.seconds > 0 ? `Send a new code in ${cooldown.seconds}s` : 'Send a new code';

  return (
    <Screen title="Confirm email" back testID="verify-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        {!workspace && nativeRole !== 'tenant' && <BrandMark />}
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Check your email.
        </AppText>
        <AppText muted>
          We sent a 6-digit code to {email || 'your email'}. The code is valid for ten minutes.
        </AppText>
      </View>

      <Card style={{ gap: space.md, padding: space.lg }}>
        <Field
          label="6-digit code"
          placeholder="123456"
          value={code}
          onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          onSubmitEditing={submit}
          error={error}
          required
        />
        {resent ? <Notice tone="success">{resent}</Notice> : null}
        {codeIssue === 'expired' ? (
          <Notice tone="warning" title="That code expired">
            Codes last ten minutes. Send a new one and enter it below.
          </Notice>
        ) : null}
        {codeIssue === 'wrong_code' ? (
          <Notice tone="danger" title="Code not recognised">
            Check the email, or send a new code. Five wrong tries lock the code.
          </Notice>
        ) : null}
        <Button label={busy ? 'Confirming…' : 'Confirm email'} onPress={submit} loading={busy} />
        <Button
          label={resendLabel}
          variant="secondary"
          onPress={resend}
          disabled={cooldown.seconds > 0}
        />
        <Button
          label="Use a different email"
          variant="ghost"
          size="small"
          onPress={() => router.replace('/auth/sign-up')}
        />
      </Card>

      {process.env.EXPO_PUBLIC_APP_ENV === 'local' && (
        <Card tone="alt" style={{ gap: space.sm }}>
          <AppText variant="label">Local development</AppText>
          <AppText muted style={{ fontSize: 13 }}>
            Use the local inbox to check your code.
          </AppText>
          <Chip
            label="Read the latest code"
            onPress={() => {
              outbox.reload();
              setOutboxMessage(
                latestCode ? `Latest code: ${latestCode}` : 'No code found for this address yet.',
              );
            }}
          />
          {outboxMessage ? <Notice tone="info">{outboxMessage}</Notice> : null}
        </Card>
      )}

      <View style={{ height: space.sm }} />
      <Button
        label="Back to sign in"
        variant="ghost"
        onPress={() => router.replace('/auth/sign-in' as never)}
      />
    </Screen>
  );
}
