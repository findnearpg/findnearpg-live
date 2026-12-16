import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BrandMark } from '../BrandMark';
import { PortalAppLinks } from '../StoreLinks';
import { useAuth } from '../auth';
import { useNotifications } from '../notifications';
import { Bell, Building2, CalendarDays, CircleUserRound, Info, Menu, ShieldCheck, Star, Wallet, X, ChevronRight, ArrowLeft } from '../icons';
import LogOut from 'lucide-react-native/icons/log-out';
import LayoutDashboard from 'lucide-react-native/icons/layout-dashboard';

const groups = [
  ['Workspace', [
    ['Overview', '/owner', LayoutDashboard],
    ['My listings', '/owner?view=listings', Building2],
    ['Visit requests', '/owner?view=visits', CalendarDays],
    ['Reviews', '/owner?view=reviews', Star],
  ]],
  ['Business', [
    ['Verification', '/owner/verification', ShieldCheck],
    ['Plans', '/owner/plan', Wallet],
  ]],
  ['Preferences', [
    ['Notifications', '/notifications', Bell],
    ['Help and support', '/support', Info],
    ['Account', '/account', CircleUserRound],
  ]],
] as const;

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export function OwnerFrame({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { unread } = useNotifications();
  const router = useRouter();
  const path = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const active = path === '/owner' && view ? path + '?view=' + view :
    path.startsWith('/owner/listing/') || path.startsWith('/listing/') || path === '/owner/create' ? '/owner?view=listings' : path;
  const auth = path.startsWith('/auth/');
  const label = groups.flatMap(g => [...g[1]]).find(([, url]) => url === active)?.[0] ?? 'Owner portal';
  const go = (url: string) => {
    setExpanded(false);
    router.navigate(url as never);
  };
  useEffect(() => {
    if (expanded) {
      const nav = document.getElementById('owner-navigation');
      (nav?.querySelector<HTMLElement>('a[aria-current]') ?? nav?.querySelector<HTMLElement>('nav a'))?.focus();
    }
  }, [expanded]);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    setExpanded(false);
    if (!auth) document.title = label + ' | FindNearPG Owners';
  }, [path, view, label, auth]);

  const logo = (
    <a href="/owner" className="op-brand" aria-label="FindNearPG owner portal home">
      <BrandMark />
    </a>
  );
  if (!user || auth) return (
    <div className="op op-guest">
      <aside><div><small>For property owners</small><h2>Manage your PG <span>in one place.</span></h2>
        <p>Keep rooms up to date, respond to visit requests and see what renters say.</p></div>
      </aside>
      <main><div className="op-welcome">{logo}<span>Owner Portal</span></div>{children}</main>
    </div>
  );
  const logout = async () => {
    setBusy(true);
    try {
      await signOut();
      router.replace('/auth/sign-in');
    } catch { setBusy(false); setError(true); }
  };
  return (
    <div className={'op op-shell' + (expanded ? ' menu-open' : '')} onKeyDown={e => {
      if (e.key === 'Escape' && expanded) { setExpanded(false); menu.current?.focus(); }
    }}>
      <aside id="owner-navigation" className="op-side">
        {logo}
        <nav aria-label="Owner">
          {groups.map(([name, links]) => (
            <div key={name}>
              <small>{name}</small>
              {links.map(([title, url, Icon]) => (
                <a key={url} href={url} aria-current={url === active ? 'page' : undefined}
                  onClick={e => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    go(url);
                  }}>
                  <Icon size={18} strokeWidth={1.8} />{title}
                  {url === '/notifications' && unread > 0 && <span className="op-count">{unread}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <PortalAppLinks />
        <div className="op-logout">
          {error && <p role="alert">Sign out failed. Check your connection and try again.</p>}
          <button onClick={logout} disabled={busy}><LogOut size={17} />{busy ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </aside>
      <div className="op-body">
        <header className="op-bar">
          <button ref={menu} className="op-icon op-menu" aria-label="Portal menu" aria-controls="owner-navigation"
            aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <X size={21} /> : <Menu size={21} />}</button>
          <a className="op-compact" href="/owner"><BrandMark compact /></a>
          <span className="op-trail">Owner Portal <ChevronRight size={15} /></span>
          <strong className="op-section">{label}</strong>
          <button className="op-icon op-bell" aria-label={'Notifications, ' + unread + ' unread'} onClick={() => go('/notifications')}>
            <Bell size={20} />{unread > 0 && <i />}
          </button>
          <button className="op-person" onClick={() => go('/account')}>
            <span className="op-sr">Open account</span>
            <span className="op-avatar">{initials(user.fullName)}</span>
            <span>{user.fullName}<small>Property owner</small></span>
          </button>
        </header>
        <main className={path === '/account' ? 'op-tabs-root' : undefined} ref={main} key={path + (view ?? '')} tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}

export function OwnerPage({ children, testID, back, title, wide }: {
  children: ReactNode; testID?: string; back: boolean; title?: string; wide: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const auth = path.startsWith('/auth/');
  const detail = path.startsWith('/listing/') || path.startsWith('/owner/listing/') || path === '/owner/create';
  const showBack = back && (detail || auth || path.startsWith('/legal/') || path === '/account-deletion');
  return (
    <div data-testid={testID} className={'op-page ' + (auth ? 'op-form' : wide ? 'op-wide' : 'op-reading')}>
      {showBack && <button className="op-back" onClick={() => {
        if (router.canGoBack()) router.back();
        else router.replace(auth ? '/auth/sign-in' : detail ? '/owner?view=listings' : '/owner');
      }}><ArrowLeft size={16} />Back</button>}
      {title && !testID && !auth && <h1>{title}</h1>}
      {children}
    </div>
  );
}
