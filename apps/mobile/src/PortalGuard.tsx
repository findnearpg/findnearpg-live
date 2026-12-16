import { Redirect, useGlobalSearchParams, useIsFocused, usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { publicPages } from '@findnearpg/shared/src/web-portals.mjs';
import { pageMetadata } from '@findnearpg/shared/src/portal-pages.mjs';
import { signInPath, useAuth } from './auth';
import { allowedPage, nativeRole, portal, portalHome, workspace } from './portal';
import { OwnerNavigation } from './owner/OwnerNavigation';
import { AdminFrame } from './AdminFrame';
import { OwnerFrame } from './owner/OwnerFrame';

export function PortalGuard({ children, missing }: { children: ReactNode; missing: boolean }) {
  const path = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const focused = useIsFocused();
  const { ready, user, expired } = useAuth();
  const allowed = allowedPage(path);
  useEffect(() => {
    if (!focused || !portal || !allowed || missing) return;
    const page = portal === 'tenant' && publicPages.get(path);
    const isPublic = !!page && document.documentElement.dataset.indexing === 'public';
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const setMeta = (name: string, value: string) => {
      const attribute = name.startsWith('og:') ? 'property' : 'name';
      const tag = document.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`) ?? document.createElement('meta');
      tag.setAttribute(attribute, name);
      tag.content = value;
      if (!tag.isConnected) document.head.append(tag);
    };
    const { title, description } = pageMetadata(portal, path, view);
    document.title = title;
    setMeta('robots', isPublic ? 'index,follow' : 'noindex,nofollow');
    setMeta('description', description);
    setMeta('og:description', description);
    setMeta('og:title', title);
    setMeta('og:url', page ? location.origin + path : location.origin + '/');
    if (page) {
      const link = canonical ?? document.createElement('link');
      link.rel = 'canonical';
      link.href = location.origin + path;
      if (!canonical) document.head.append(link);
    } else canonical?.remove();
  }, [allowed, focused, missing, path, view]);
  // Expo keeps background screens mounted. Only the focused portal screen may
  // hold a credential form or load private data for the current account.
  if (!focused) return workspace ? null : children;
  if (missing) return children;
  if (!allowed) return <Redirect href={portalHome} />;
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
