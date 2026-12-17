import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { View, useWindowDimensions, type TextInput } from 'react-native';
import { ApiError, errorMessage } from '../../src/api';
import { nativeRole, audience, openOwnerSite, portal, workspace } from '../../src/portal';
import { returnPath, useAuth } from '../../src/auth';
import { colors, radii, shadow, space } from '../../src/theme';
import { AppText, BrandMark, Button, Field, Notice, Screen } from '../../src/ui';
import { PortalAppLinks } from '../../src/StoreLinks';
import { GoogleSignIn } from '../../src/GoogleSignIn';

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string; reason?: string }>();
  const next = returnPath(params.next);
  const expired = params.reason === 'expired';
  const { signIn } = useAuth();

  const { width } = useWindowDimensions();
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const owner = portal === 'owner';
  const admin = portal === 'admin';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ownerLink, setOwnerLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleChallenge, setGoogleChallenge] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const clearError = () => {
    if (error) {
      setError(null);
      setFocusedField(null);
      setOwnerLink(false);
    }
  };
  const acceptGoogleAdmin = useCallback((verifiedEmail: string, challenge: string) => {
    setEmail(verifiedEmail);
    setGoogleChallenge(challenge);
    setPassword('');
    setError(null);
  }, []);

  const submit = async () => {
    if (busy || googleBusy) return;
    clearError();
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
    setBusy(true);
    try {
      const user = await signIn(admin ? 'findnearpg@gmail.com' : email.trim(), password, googleChallenge ?? undefined);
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
  const recoverPath = `/auth/recover?email=${encodeURIComponent(admin ? 'findnearpg@gmail.com' : email.trim())}${next ? '&next=' + encodeURIComponent(next) : ''}${googleChallenge ? '&googleChallenge=' + encodeURIComponent(googleChallenge) : ''}`;

  return (
    <Screen title={workspace ? undefined : 'Sign in'} back={audience === 'tenant'} testID="sign-in-screen">
      <View style={[
        { gap: space.md },
        !owner && {
          backgroundColor: colors.surface, padding: width >= 560 ? space.xxl : space.md,
          borderWidth: 1, borderColor: colors.border, borderRadius: radii.lg, ...shadow.raised,
        },
      ]}>
        <View style={{ gap: space.xs, marginBottom: space.xs }}>
          {nativeRole === 'owner' && <BrandMark />}
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: width < 380 ? 26 : 32, lineHeight: 38 }}>
            {admin ? 'Admin sign in' : audience === 'owner' ? 'Owner sign in' : 'Welcome back.'}
          </AppText>
          <AppText muted variant="small">
            {admin ? 'Continue with the authorized Google account, then confirm your administrator password.'
              : audience === 'owner' ? 'Sign in to manage your PGs and visit requests.'
              : 'Sign in to save PGs, arrange visits and track bookings.'}
            {next ? ' You will return to where you left off.' : ''}
          </AppText>
        </View>
        {expired ? (
          <Notice tone="warning" title="You were signed out">
            Your session ended after a long break. Sign in to carry on with what you were doing.
          </Notice>
        ) : null}
        {admin && <GoogleSignIn next={next} disabled={busy} busy={googleBusy} setBusy={setGoogleBusy}
          onAdminChallenge={acceptGoogleAdmin} />}
        {!admin && <GoogleSignIn next={next} disabled={busy} busy={googleBusy} setBusy={setGoogleBusy} />}
        {admin && !googleChallenge ? <Notice tone="info">Sign in with Google to continue.</Notice> : null}
        {admin && googleChallenge ? <Notice tone="success" title="Google account verified">{email}</Notice> : null}
        {!admin && <Field
          label="Email"
          value={email}
          onChangeText={text => { setEmail(text); clearError(); }}
          onSubmitEditing={() => passwordInput.current?.focus()}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          error={focusedField === 'email' ? error : null}
        />}
        {(!admin || googleChallenge) && <Field
          label="Password"
          value={password}
          inputRef={passwordInput}
          onChangeText={text => { setPassword(text); clearError(); }}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          error={focusedField === 'password' ? error : null}
        />}
        {error && !focusedField ? <Notice tone="danger">{error}</Notice> : null}
        {ownerLink && portal === 'tenant' && <Button label="Open owner portal" variant="secondary" onPress={openOwnerSite} />}
        {(!admin || googleChallenge) && <Button label={busy ? 'Verifying…' : 'Verify password and sign in'} onPress={submit} loading={busy} disabled={googleBusy} />}
        <View style={{ alignItems: 'center', marginTop: -space.xs }}>
          {(!admin || googleChallenge) && <Button label="Forgot password? Get a code by email" variant="ghost" size="small" onPress={() => router.push(recoverPath as never)} />}
        </View>
        {!admin && (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm,
            flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="small" muted>New to FindNearPG?</AppText>
            <Button
              label={audience === 'owner' ? 'Create an owner account' : 'Create an account'}
              variant="ghost"
              size="small"
              onPress={() => router.push(signUpPath as never)}
            />
          </View>
        )}
      </View>
      {audience === 'tenant' && <Button
        label="Keep browsing without an account"
        variant="ghost"
        size="small"
        onPress={() => router.replace('/(tabs)')}
      />}
      {workspace && <AppText variant="caption" muted center>Using a shared device? Sign out when you finish.</AppText>}
      <PortalAppLinks />
    </Screen>
  );
}
