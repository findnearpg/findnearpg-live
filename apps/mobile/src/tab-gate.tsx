import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';

/**
 * Tab navigators keep inactive screens mounted on web, where they still cover
 * the active tab and swallow pointer events. Rendering only the focused tab
 * keeps one interactive screen in the document at a time.
 */
export function TabGate({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  if (!focused) return null;
  return <>{children}</>;
}
