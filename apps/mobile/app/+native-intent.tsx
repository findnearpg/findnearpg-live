// The browser session consumes this callback. Expo Router must not navigate
// away from the component holding the PKCE verifier while the app is open.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (/^findnearpg(?:-owner)?:\/\/google-auth(?:\?|$)/.test(path)) {
    return initial ? '/auth/sign-in' : null;
  }
  return path;
}
