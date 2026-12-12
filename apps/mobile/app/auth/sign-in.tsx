import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { errorMessage } from '../../src/api';
import { returnPath, useAuth } from '../../src/auth';
import { colors, space } from '../../src/theme';
import { AppText, BrandMark, Button, Card, Field, Notice, Screen } from '../../src/ui';

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string; reason?: string }>();
  const next = returnPath(params.next);
  const expired = params.reason === 'expired';
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter the email you signed up with.');
      setFocusedField('email');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      setFocusedField('password');
      return;
    }
    setFocusedField(null);
    setBusy(true);
    try {
      const user = await signIn(email.trim(), password);
      const destination =
        next ?? (user.role === 'owner' ? '/owner' : user.role === 'admin' ? '/admin' : '/account');
      router.replace(destination as never);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const signUpPath = next ? `/auth/sign-up?next=${encodeURIComponent(next)}` : '/auth/sign-up';
  const recoverPath = `/auth/recover?email=${encodeURIComponent(email.trim())}${next ? '&next=' + encodeURIComponent(next) : ''}`;

  return (
    <Screen title="Sign in" back testID="sign-in-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        <BrandMark />
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Welcome back.
        </AppText>
        <AppText muted>
          Sign in to save PGs, request visits and follow your bookings.
          {next ? ' You will return to where you left off.' : ''}
        </AppText>
      </View>

      <Card style={{ gap: space.md, padding: space.lg }}>
        {expired ? (
          <Notice tone="warning" title="You were signed out">
            Your session ended after a long break. Sign in to carry on with what you were doing.
          </Notice>
        ) : null}
        <Field
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          error={focusedField === 'email' ? error : null}
        />
        <Field
          label="Password"
          placeholder="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          error={focusedField === 'password' ? error : null}
        />
        {error && !focusedField ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={busy ? 'Signing in…' : 'Sign in'} onPress={submit} loading={busy} />
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <Button
            label="Forgot password?"
            variant="ghost"
            size="small"
            onPress={() => router.push(recoverPath as never)}
          />
          <Button
            label="Create an account"
            variant="ghost"
            size="small"
            onPress={() => router.push(signUpPath as never)}
          />
        </View>
      </Card>

      <Button
        label="Keep browsing without an account"
        variant="ghost"
        onPress={() => router.replace('/(tabs)')}
      />
      <AppText muted center style={{ fontSize: 12.5 }}>
        Sessions stay on this device. Sign out from Account when you finish.
      </AppText>
      <View style={{ height: space.sm }} />
      <AppText muted center style={{ fontSize: 12.5, color: colors.muted }}>
        Protected by password sign-in. OTP codes are sent by email and expire after ten minutes.
      </AppText>
    </Screen>
  );
}
