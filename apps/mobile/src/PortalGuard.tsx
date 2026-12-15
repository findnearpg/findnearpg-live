import { Redirect, useIsFocused, usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { publicPages } from '@findnearpg/shared/src/web-portals.mjs';
import { signInPath, useAuth } from './auth';
import { allowedPage, nativeRole, portal, portalHome, workspace } from './portal';
import { OwnerNavigation } from './owner/OwnerNavigation';
import { AdminFrame } from './AdminFrame';
import { OwnerFrame } from './owner/OwnerFrame';

export function PortalGuard({ children }: { children: ReactNode }) {
  const path = usePathname();
  const focused = useIsFocused();
  const { ready, user, expired } = useAuth();
  useEffect(() => {
    if (!focused || portal !== 'tenant') return;
    const page = publicPages.get(path);
    const isPublic = !!page && document.documentElement.dataset.indexing === 'public';
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const setMeta = (name: string, value: string) => {
      document.querySelector<HTMLMetaElement>(`meta[name="${name}"],meta[property="${name}"]`)?.setAttribute('content', value);
    };
    const description = page?.description ?? 'FindNearPG renter portal';
    setMeta('robots', isPublic ? 'index,follow' : 'noindex,nofollow');
    setMeta('description', description);
    setMeta('og:description', description);
    setMeta('og:title', page ? page.title + ' | FindNearPG' : 'FindNearPG');
    setMeta('og:url', page ? location.origin + path : location.origin + '/');
    if (page) {
      const link = canonical ?? document.createElement('link');
      link.rel = 'canonical';
      link.href = location.origin + path;
      if (!canonical) document.head.append(link);
    } else canonical?.remove();
  }, [focused, path]);
  // Expo keeps background screens mounted. Only the focused portal screen may
  // hold a credential form or load private data for the current account.
  if (!focused) return workspace ? null : children;
  if (!allowedPage(path)) return <Redirect href={portalHome} />;
  if (!workspace && nativeRole !== 'owner') return children;
  if (!ready) return null;
  if (path === '/') return <Redirect href={user ? portalHome : '/auth/sign-in'} />;
  const guestPage = path.startsWith('/auth/') || path.startsWith('/legal/') ||
    path === '/support' || path === '/account-deletion' || path === '/account';
  if (!user && !guestPage) {
    return <Redirect href={signInPath(path, expired ? 'expired' : undefined) as never} />;
  }
  if (nativeRole === 'owner') return user && !path.startsWith('/auth/')
    ? <OwnerNavigation>{children}</OwnerNavigation> : children;
  return portal === 'owner' ? <OwnerFrame>{children}</OwnerFrame> : <AdminFrame>{children}</AdminFrame>;
}
