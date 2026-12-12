import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Native tokens use the OS keychain. The browser stores only a marker.
 * The session itself is a same-origin HttpOnly cookie. */
const SESSION_KEY = 'findnearpg.session.v1';
const SECURE = Platform.OS !== 'web';

export async function readSessionValue(): Promise<string | null> {
  if (SECURE) {
    const value = await SecureStore.getItemAsync(SESSION_KEY);
    if (value) return value;
    // Move a session written before secure storage existed, then drop the copy.
    const legacy = await AsyncStorage.getItem(SESSION_KEY).catch(() => null);
    if (legacy) {
      await SecureStore.setItemAsync(SESSION_KEY, legacy);
      await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
      return legacy;
    }
    return null;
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
  await AsyncStorage.setItem(SESSION_KEY, 'cookie');
}

export async function clearSessionValue(): Promise<void> {
  if (SECURE) {
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
    return;
  }
  await AsyncStorage.removeItem(SESSION_KEY);
}
