import { Redirect, useGlobalSearchParams, useIsFocused, usePathname } from 'expo-router';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import { publicPages } from '@findnearpg/shared/src/web-portals.mjs';
import { pageMetadata } from '@findnearpg/shared/src/portal-pages.mjs';
import { signInPath, useAuth } from './auth';
import { allowedPage, nativeRole, portal, portalHome, workspace } from './portal';

const AdminFrame = lazy(() => import('./AdminFrame').then(module => ({ default: module.AdminFrame })));
const OwnerFrame = lazy(() => import('./owner/OwnerFrame').then(module => ({ default: module.OwnerFrame })));
const OwnerNavigation = lazy(() => import('./owner/OwnerNavigation').then(module => ({ default: module.OwnerNavigation })));

export function PortalGuard({ children, missing }: { children: ReactNode; missing: boolean }) {
  const path = usePathname();
  const params = useGlobalSearchParams<{ view?: string }>();
  const { view } = params;
  const routerSearch = new URLSearchParams(Object.entries(params)
    .flatMap(([key, value]) => typeof value === 'string' ? [[key, value]] : [])).toString();
  const [, refreshBrowserUrl] = useState(0);
  const search = nativeRole === null && typeof window !== 'undefined'
    ? window.location.search.slice(1) : routerSearch;
  const focused = useIsFocused();
  const { ready, user, expired } = useAuth();
  const allowed = allowedPage(path);
  useEffect(() => {
    if (nativeRole !== null || typeof window === 'undefined') return;
    const sync = () => refreshBrowserUrl(value => value + 1);
    window.addEventListener('popstate', sync);
    window.addEventListener('findnearpg:searchurlchange', sync);
    sync();
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('findnearpg:searchurlchange', sync);
    };
  }, [refreshBrowserUrl]);
  useEffect(() => {
    if (!focused || !portal || !allowed || missing) return;
    if (path !== location.pathname) return;
    for (const schema of document.querySelectorAll('script[type="application/ld+json"]')) {
      if (path !== '/' && schema.textContent?.includes('"FAQPage"')) schema.remove();
      if (!path.startsWith('/listing/') || !schema.textContent?.includes(path)) {
        if (schema.textContent?.includes('"BreadcrumbList"')) schema.remove();
      }
    }
    const page = portal === 'tenant' && publicPages.get(path);
    const isPublic = !!page && document.documentElement.dataset.indexing === 'public' && !(path === '/search' && search);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const setMeta = (name: string, value: string) => {
      const attribute = name.startsWith('og:') ? 'property' : 'name';
      const tag = document.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`) ?? document.createElement('meta');
      tag.setAttribute(attribute, name);
      tag.content = value;
      if (!tag.isConnected) document.head.append(tag);
    };
    const { title, description } = pageMetadata(portal, path, view, search);
    document.title = title;
    setMeta('robots', isPublic ? 'index,follow' : 'noindex,nofollow');
    setMeta('description', description);
    setMeta('og:description', description);
    setMeta('og:title', title);
    setMeta('og:url', page ? location.origin + path : location.origin + '/');
    if (isPublic) {
      const link = canonical ?? document.createElement('link');
      link.rel = 'canonical';
      link.href = location.origin + path;
      if (!canonical) document.head.append(link);
    } else canonical?.remove();
  }, [allowed, focused, missing, path, view, search]);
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
  if (nativeRole === 'owner' && (!user || path.startsWith('/auth/'))) return children;
  const Frame = nativeRole === 'owner' ? OwnerNavigation : portal === 'owner' ? OwnerFrame : AdminFrame;
  return <Suspense fallback={<ActivityIndicator accessibilityLabel="Loading workspace" />}>
    <Frame>{children}</Frame>
  </Suspense>;
}
