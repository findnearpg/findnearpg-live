import { Platform } from 'react-native';
import type { UserRole } from '@findnearpg/shared';
import { portalPage } from '@findnearpg/shared/src/web-portals.mjs';

// The web entry and the installed binary each select exactly one audience.
export const nativeRole = Platform.OS === 'web' ? null :
  process.env.EXPO_PUBLIC_APP_VARIANT === 'owner' ? 'owner' : 'tenant';
const site = Platform.OS === 'web' && typeof document !== 'undefined'
  ? document.querySelector('meta[name="findnearpg-portal"]')?.getAttribute('content')
  : null;
export const portal: UserRole | null = Platform.OS !== 'web' ? null
  : site === 'owner' || site === 'admin' ? site : 'tenant';
export const workspace = portal === 'owner' || portal === 'admin';
// Only the website's HTML can opt into compatibility with the pre-activity API.
export const legacyWebApi = portal !== null && typeof document !== 'undefined' &&
  document.documentElement.dataset.apiProfile === '012';
export const audience = portal ?? nativeRole ?? 'tenant';
export const portalHome = audience === 'owner' ? '/owner' : audience === 'admin' ? '/admin' : '/';
export const portalLabel = portal === 'admin' ? 'Administration' : portal === 'owner' ? 'Owner portal' : 'Renter';

export function allowedPage(path: string) {
  return portalPage(audience, path);
}

export function ownerSiteUrl() {
  const { hostname, protocol, port } = window.location;
  const host = hostname === '127.0.0.1' ? 'localhost' : hostname;
  const domain = host.startsWith('www.') ? host.slice(4) : host;
  return protocol + '//owner.' + domain + (port ? ':' + port : '') + '/';
}

export function openOwnerSite() {
  if (portal === 'tenant') window.location.assign(ownerSiteUrl());
}
