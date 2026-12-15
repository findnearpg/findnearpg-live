import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useAuth } from './auth';
import { Button, Notice } from './ui';
import { audience } from './portal';

export function SignOutButton({ variant, size }: { variant: 'ghost' | 'danger'; size?: 'small' }) {
  const { signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await signOut();
      router.replace(audience === 'tenant' ? '/(tabs)' : '/auth/sign-in');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {failed && (
        <Notice tone="danger" title="Sign out failed">
          Your session may still be active. Check your connection and try again.
        </Notice>
      )}
      <Button label="Sign out" size={size} variant={variant} loading={busy} onPress={submit} />
    </>
  );
}
