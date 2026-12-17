import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApiError, endpoints, errorMessage, retryAfterSeconds } from '../../src/api';
import { returnPath, useAuth } from '../../src/auth';
import { codeFailure, useCooldown, useQuery } from '../../src/hooks';
import { space } from '../../src/theme';
import { nativeRole, workspace } from '../../src/portal';
import { AppText, BrandMark, Button, Card, Chip, Field, Notice, Screen } from '../../src/ui';

export default function VerifyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; next?: string; delivery?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  const next = returnPath(params.next);
  const { verify } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [delivery, setDelivery] = useState<'unconfirmed' | 'resent' | null>(
    params.delivery === 'unconfirmed' ? 'unconfirmed' : null,
  );
  const [outboxMessage, setOutboxMessage] = useState<string | null>(null);
  const [codeIssue, setCodeIssue] = useState<'expired' | 'wrong_code' | null>(null);
  const { seconds, start } = useCooldown();
  useEffect(() => {
    if (params.delivery === 'unconfirmed') start(30);
  }, [params.delivery, start]);

  const outbox = useQuery(
    (signal) =>
      process.env.EXPO_PUBLIC_APP_ENV === 'local' && email
        ? endpoints.devOutbox(email, signal)
        : Promise.resolve({ items: [] }),
    [email],
  );

  const latestCode = outbox.data?.items?.flatMap((item) => item.body.match(/\b\d{6}\b/g) ?? []).at(0);

  const submit = async () => {
    if (busy || resending) return;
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
    if (busy || resending || seconds > 0) return;
    setResending(true);
    setDelivery(null);
    setError(null);
    setCodeIssue(null);
    try {
      const result = await endpoints.requestOtp(email, 'signup_verify');
      start(result.resendAfterSeconds ?? 30);
      setCode('');
      setDelivery('resent');
      outbox.reload();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'mail_unconfirmed') {
        start(retryAfterSeconds(caught));
        setCode('');
        setDelivery('unconfirmed');
      } else {
        const wait = retryAfterSeconds(caught, 0);
        if (wait > 0) start(wait);
        setError(errorMessage(caught));
      }
    } finally {
      setResending(false);
    }
  };

  const resendLabel =
    seconds > 0 ? `Send a new code in ${seconds}s` : 'Send a new code';

  return (
    <Screen title="Confirm email" back testID="verify-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        {!workspace && nativeRole !== 'tenant' && <BrandMark />}
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Check your email.
        </AppText>
        <AppText muted>
          Enter the latest 6-digit code for {email || 'your email'}. Codes expire after ten minutes.
        </AppText>
      </View>

      <Card style={{ gap: space.md, padding: space.lg }}>
        {delivery === 'unconfirmed' && (
          <Notice tone="warning" title="We couldn’t confirm email delivery">
            Check your inbox and spam folder. If no code arrives, select “Send a new code”.
          </Notice>
        )}
        <Field
          label="6-digit code"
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
        {delivery === 'resent' && (
          <Notice tone="success">New code sent to {email}. The previous one no longer works.</Notice>
        )}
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
        <Button label={busy ? 'Confirming…' : 'Confirm email'} onPress={submit} loading={busy} disabled={resending} />
        <Button
          label={resending ? 'Sending…' : resendLabel}
          variant="secondary"
          onPress={resend}
          loading={resending}
          disabled={busy || seconds > 0}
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
