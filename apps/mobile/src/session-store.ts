import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Bearer sessions live in the OS keychain (expo-secure-store) on Android and
 * iOS. expo-secure-store has no web implementation, so the web export falls
 * back to AsyncStorage, which is the only storage the browser profile offers.
 */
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
  return AsyncStorage.getItem(SESSION_KEY);
}

export async function writeSessionValue(value: string): Promise<void> {
  if (SECURE) {
    await SecureStore.setItemAsync(SESSION_KEY, value);
    return;
  }
  await AsyncStorage.setItem(SESSION_KEY, value);
}

export async function clearSessionValue(): Promise<void> {
  if (SECURE) {
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
    return;
  }
  await AsyncStorage.removeItem(SESSION_KEY);
}
