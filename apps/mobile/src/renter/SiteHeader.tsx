import { Link, usePathname } from 'expo-router';
import { useEffect, useId, useRef, useState } from 'react';
import Smartphone from 'lucide-react-native/icons/smartphone';
import { useAuth } from '../auth';
import { BrandMark } from '../BrandMark';
import { Building2, CalendarDays, CircleUserRound, Heart, House, Info, Menu, Search, X } from '../icons';
import { useNotifications } from '../notifications';
import { openOwnerSite } from '../portal';

const destinations = [
  ['Home', '/', House],
  ['Search', '/search', Search],
  ['Saved', '/saved', Heart],
  ['Visit requests', '/bookings', CalendarDays, 'Bookings'],
] as const;

function initials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toLocaleUpperCase()).join('');
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { unread } = useNotifications();
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const blurFrame = useRef<number | null>(null);
  const navId = useId();
  const account = user ? '/account' : '/auth/sign-in';
  const accountLabel = user ? 'Account' + (unread ? ' (' + unread + ')' : '') : 'Sign in';

  useEffect(() => {
    if (expanded) navigation.current?.querySelector('a')?.focus();
  }, [expanded]);
  useEffect(() => () => {
    if (blurFrame.current !== null) cancelAnimationFrame(blurFrame.current);
  }, []);

  return (
    <header className="renter-header" onBlur={event => {
      const header = event.currentTarget;
      if (blurFrame.current !== null) cancelAnimationFrame(blurFrame.current);
      blurFrame.current = requestAnimationFrame(() => {
        blurFrame.current = null;
        if (!header.contains(document.activeElement)) setExpanded(false);
      });
    }} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false);
        menu.current?.focus();
      }
    }}>
      <div className="renter-header-inner">
        <Link href="/" aria-label="FindNearPG home" onPress={() => setExpanded(false)}><BrandMark compact /></Link>
        <nav ref={navigation} id={navId} aria-label="Main navigation" data-open={expanded}>
          {destinations.map(([label, path, Icon, homeLabel]) => (
            <Link key={path} href={path} aria-current={pathname === path ? 'page' : undefined}
              onPress={() => setExpanded(false)}>
              <Icon size={18} />{pathname === '/' && homeLabel ? homeLabel : label}
            </Link>
          ))}
          <Link href="/support" className="renter-nav-mobile" aria-current={pathname === '/support' ? 'page' : undefined}
            onPress={() => setExpanded(false)}><Info size={18} />Help and support</Link>
          <button type="button" className="renter-nav-mobile renter-owner" onClick={openOwnerSite}>
            <Building2 size={18} />List your PG
          </button>
        </nav>
        <div className="renter-header-actions">
          {pathname === '/' && (
            <button type="button" aria-label="Mobile apps for Android and iOS" onClick={() => {
              setExpanded(false);
              const section = document.getElementById('mobile-apps');
              section?.focus({ preventScroll: true });
              section?.scrollIntoView({ block: 'start' });
            }}>
              <Smartphone size={18} />
              <span>Mobile apps</span>
            </button>
          )}
          <button type="button" className="renter-owner" onClick={openOwnerSite}>
            <Building2 size={18} />List your PG
          </button>
          <button type="button" ref={menu} className="renter-menu" aria-label="Menu" aria-expanded={expanded}
            aria-controls={navId} onClick={() => setExpanded(value => !value)}>
            {expanded ? <X size={22} /> : <Menu size={22} />}
          </button>
          <Link href={account} className={`renter-account${user ? ' renter-account-avatar' : ''}`} aria-label={accountLabel} aria-current={pathname === account ? 'page' : undefined}
            onPress={() => setExpanded(false)}>
            {user ? <span aria-hidden="true">{initials(user.fullName) || <CircleUserRound size={20} />}</span> : <><CircleUserRound size={18} /><span>{accountLabel}</span></>}
          </Link>
        </div>
      </div>
    </header>
  );
}
