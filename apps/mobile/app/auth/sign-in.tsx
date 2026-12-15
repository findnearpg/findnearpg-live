import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiError, errorMessage } from '../../src/api';
import { nativeRole, audience, openOwnerSite, portal, workspace } from '../../src/portal';
import { returnPath, useAuth } from '../../src/auth';
import { colors, space } from '../../src/theme';
import { AppText, BrandMark, Button, Card, Field, Notice, Screen } from '../../src/ui';
import { PortalAppLinks } from '../../src/StoreLinks';

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string; reason?: string }>();
  const next = returnPath(params.next);
  const expired = params.reason === 'expired';
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ownerLink, setOwnerLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setOwnerLink(false);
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
      setOwnerLink(caught instanceof ApiError && caught.code === 'owner_site');
    } finally {
      setBusy(false);
    }
  };

  const signUpPath = next ? `/auth/sign-up?next=${encodeURIComponent(next)}` : '/auth/sign-up';
  const recoverPath = `/auth/recover?email=${encodeURIComponent(email.trim())}${next ? '&next=' + encodeURIComponent(next) : ''}`;

  return (
    <Screen title={workspace ? undefined : 'Sign in'} back={audience === 'tenant'} testID="sign-in-screen">
      <View style={{ gap: 6, paddingTop: space.xs }}>
        {!workspace && nativeRole !== 'tenant' && <BrandMark />}
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {portal === 'admin' ? 'Admin sign in' : audience === 'owner' ? 'Owner sign in' : 'Welcome back.'}
        </AppText>
        <AppText muted>
          {portal === 'admin' ? 'Use your assigned administrator account to review listings, verify owners and manage support.'
            : audience === 'owner' ? 'Manage your properties, update room availability and respond to visit requests.'
            : 'Sign in to save PGs, request visits and follow your bookings.'}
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
        {ownerLink && portal === 'tenant' && <Button label="Open owner portal" variant="secondary" onPress={openOwnerSite} />}
        <Button label={busy ? 'Signing in…' : 'Sign in'} onPress={submit} loading={busy} />
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <Button
            label="Forgot password?"
            variant="ghost"
            size="small"
            onPress={() => router.push(recoverPath as never)}
          />
          {portal !== 'admin' && <Button
            label={audience === 'owner' ? 'Create an owner account' : 'Create an account'}
            variant="ghost"
            size="small"
            onPress={() => router.push(signUpPath as never)}
          />}
        </View>
      </Card>

      {audience === 'tenant' && <Button
        label="Keep browsing without an account"
        variant="ghost"
        onPress={() => router.replace('/(tabs)')}
      />}
      <AppText muted center style={{ fontSize: 12.5 }}>
        {workspace ? 'On a shared device, sign out when you finish.' : 'Sessions stay on this device. Sign out from Account when you finish.'}
      </AppText>
      {!workspace && <View style={{ height: space.sm }} />}
      {!workspace && <AppText muted center style={{ fontSize: 12.5, color: colors.muted }}>
        Protected by password sign-in. OTP codes are sent by email and expire after ten minutes.
      </AppText>}
      <PortalAppLinks />
    </Screen>
  );
}
