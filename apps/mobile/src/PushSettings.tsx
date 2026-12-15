import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { enabled } from './usePushInbox';
import { PUSH_KEY as key } from './session-store';
import { endpoints, errorMessage } from './api';
import { useAuth } from './auth';
import { AppText, Button, Card, Notice } from './ui';

export function PushSettings() {
  const { token } = useAuth();
  const [address, setAddress] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (enabled) void SecureStore.getItemAsync(key).then(setAddress).catch(() => setMessage('Could not load device settings.'));
  }, []);
  const toggle = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setMessage('');
    try {
      if (address) {
        await endpoints.device(token, address, false);
        await SecureStore.deleteItemAsync(key);
        setAddress(null);
      } else {
        const service = await import('expo-notifications');
        if (Platform.OS === 'android') {
          await service.setNotificationChannelAsync('updates', { name: 'FindNearPG updates', importance: service.AndroidImportance.DEFAULT });
        }
        if (!(await service.requestPermissionsAsync()).granted) {
          setMessage('Allow notifications in device settings to receive alerts. Your inbox still works.');
          return;
        }
        const push = await service.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
        await endpoints.device(token, push.data, true);
        await SecureStore.setItemAsync(key, push.data);
        setAddress(push.data);
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally { setBusy(false); }
  }, [address, token]);
  if (!enabled || !token) return null;
  return <Card style={{ gap: 10 }}>
    <AppText bold>Device alerts</AppText>
    <AppText muted>Get a private reminder when there’s a new update in your inbox.</AppText>
    {message ? <Notice tone="warning">{message}</Notice> : null}
    <Button label={address ? 'Turn off alerts' : 'Enable alerts'} variant="secondary" onPress={toggle} loading={busy} />
  </Card>;
}
