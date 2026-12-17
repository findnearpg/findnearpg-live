import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth, signInPath } from '../src/auth';
import { errorMessage, type AccountDeletionResult } from '../src/api';
import { AppText, Button, Card, Field, Notice, Screen } from '../src/ui';
import { space } from '../src/theme';

export default function AccountDeletionPage() {
  const router = useRouter();
  const { user, ready, deleteAccount, checkAccountDeletion } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AccountDeletionResult | null>(null);

  const submit = async () => {
    if (confirmation !== 'DELETE MY ACCOUNT' || !password) return;
    setBusy(true);
    setError('');
    try {
      setResult(await deleteAccount(password));
      setPassword('');
      setConfirmation('');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const refreshStatus = async () => {
    if (!result || busy) return;
    setBusy(true);
    setError('');
    try {
      setResult(await checkAccountDeletion(result.requestId));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Delete account" back testID="account-deletion-screen">
      <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
        Delete your account.
      </AppText>
      <AppText muted>
        You can request deletion here on the web or in the FindNearPG app under Account. We verify your password, revoke active sessions, remove profile and verification files, cancel active visit requests, and anonymize retained visit receipts. Historical receipts remain only so the other participant can keep their booking history.
      </AppText>
      {!ready ? <AppText muted>Checking your session…</AppText> : null}
      {ready && !user ? (
        <Card style={{ gap: space.sm }}>
          <AppText bold>Sign in to confirm this request.</AppText>
          <Button label="Sign in to delete account" onPress={() => router.push(signInPath('/account-deletion') as never)} />
        </Card>
      ) : null}
      {user && !result ? (
        <Card style={{ gap: space.sm }}>
          <AppText bold>Account: {user.email}</AppText>
          <Button label="Set or reset password by email" variant="ghost" size="small"
            onPress={() => router.push({ pathname: '/auth/recover', params: { email: user.email, next: '/account-deletion' } })} />
          <Field label="Current password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" editable={!busy} />
          <Field label="Type DELETE MY ACCOUNT to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button label="Permanently delete account" variant="danger" loading={busy} disabled={!password || confirmation !== 'DELETE MY ACCOUNT'} onPress={() => void submit()} />
        </Card>
      ) : null}
      {result ? (
        <Card style={{ gap: space.sm }}>
          <Notice tone={result.status === 'completed' ? 'success' : 'info'} title={result.status === 'completed' ? 'Account deletion complete' : 'Account deletion is processing'}>
            Your account sessions are revoked. Contact details and associated files are removed. Retained visit receipts do not include your account details.
          </Notice>
          <AppText muted variant="caption">Request ID: {result.requestId}</AppText>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {result.status === 'pending' ? <Button label="Check deletion status" variant="secondary" loading={busy} onPress={() => void refreshStatus()} /> : null}
        </Card>
      ) : null}
      {!user && result?.status === 'completed' ? <AppText muted>This request is complete. You can close this page.</AppText> : null}
    </Screen>
  );
}
