import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { endpoints } from './api';
import { useAuth } from './auth';
import { PUSH_KEY } from './session-store';

export const enabled = Platform.OS !== 'web' && Constants.expoConfig?.extra?.push === true;

export function usePushInbox(refresh: () => Promise<void>) {
  const router = useRouter();
  const { token } = useAuth();
  useEffect(() => {
    if (!enabled || !token) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import('expo-notifications').then(async service => {
      if (disposed) return;
      const open = (response: import('expo-notifications').NotificationResponse | null) => {
        if (disposed || response?.notification.request.content.data?.screen !== 'notifications') return;
        service.clearLastNotificationResponse();
        router.navigate('/notifications');
      };
      const received = service.addNotificationReceivedListener(() => void refresh());
      const tapped = service.addNotificationResponseReceivedListener(open);
      cleanup = () => { received.remove(); tapped.remove(); };
      open(service.getLastNotificationResponse());
      const address = await SecureStore.getItemAsync(PUSH_KEY);
      if (address && !disposed && (await service.getPermissionsAsync()).granted) {
        const current = await service.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
        if (current.data !== address && !disposed && await SecureStore.getItemAsync(PUSH_KEY) === address) {
          await endpoints.device(token, current.data, true);
          if (disposed || await SecureStore.getItemAsync(PUSH_KEY) !== address) {
            await endpoints.device(token, current.data, false);
            return;
          }
          await SecureStore.setItemAsync(PUSH_KEY, current.data);
          await endpoints.device(token, address, false);
        }
      }
    }).catch(() => undefined);
    return () => { disposed = true; cleanup?.(); };
  }, [token, refresh, router]);
}

