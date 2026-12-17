import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { nativeRole } from './portal';

/** Native tokens use the OS keychain. The browser stores only a marker.
 * The session itself is a same-origin HttpOnly cookie. */
const SESSION_KEY = nativeRole ? 'findnearpg.' + nativeRole + '.v2' : 'findnearpg.session.v1';
const SECURE = Platform.OS !== 'web';
export const PUSH_KEY = 'findnearpg.push.v1';

export async function readSessionValue(): Promise<string | null> {
  if (SECURE) {
    // The former combined app could hold a different role. Require a new sign-in.
    if (nativeRole === 'tenant') {
      await SecureStore.deleteItemAsync('findnearpg.session.v1').catch(() => undefined);
      await AsyncStorage.removeItem('findnearpg.session.v1').catch(() => undefined);
    }
    return SecureStore.getItemAsync(SESSION_KEY);
  }
  const stored = await AsyncStorage.getItem(SESSION_KEY);
  if (stored && stored !== 'cookie') await AsyncStorage.removeItem(SESSION_KEY);
  return stored === 'cookie' ? JSON.stringify({ token: 'cookie' }) : null;
}

export async function writeSessionValue(value: string): Promise<void> {
  if (SECURE) {
    await SecureStore.setItemAsync(SESSION_KEY, value);
    return;
  }
  // Do not carry this tab's anonymous viewing history into an account.
  try { window.sessionStorage.removeItem('fnpg.guest.viewed'); } catch { /* Storage disabled. */ }
  await AsyncStorage.setItem(SESSION_KEY, 'cookie');
}

export async function clearSessionValue(): Promise<void> {
  if (SECURE) {
    await SecureStore.deleteItemAsync(PUSH_KEY).catch(() => undefined);
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
    return;
  }
  await AsyncStorage.removeItem(SESSION_KEY);
}
