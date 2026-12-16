import { Link } from 'expo-router';
import { BrandMark } from '../BrandMark';
import { supportEmail, supportPhone } from '../contact';
import { ownerSiteUrl } from '../portal';

export function SiteFooter() {
  const year = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format();
  return (
    <footer className="renter-footer">
      <div className="rf-main">
        <div className="rf-brand">
          <Link href="/" aria-label="FindNearPG homepage"><BrandMark /></Link>
          <p>Compare PGs, shortlist rooms and plan a visit with the owner.</p>
        </div>
        <nav aria-label="Find a room">
          <h2>Find a room</h2>
          <Link href="/search">Browse PGs</Link>
          <Link href="/saved">Saved rooms</Link>
          <Link href="/bookings">Visit requests</Link>
        </nav>
        <nav aria-label="Support and account">
          <h2>Help &amp; account</h2>
          <Link href="/support">Help and support</Link>
          <Link href="/account">My account</Link>
          <Link href="/account-deletion">Account deletion</Link>
          {supportEmail && <a href={'mailto:' + supportEmail}>Email support</a>}
          {supportPhone && <a href={supportPhone.href}>Call support</a>}
        </nav>
        <div className="rf-owner">
          <h2>Property owners</h2>
          <p>List rooms and manage visit requests.</p>
          <a href={ownerSiteUrl()}>Open owner portal <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <div className="rf-base">
        <div>
          <span>© {year} FindNearPG</span>
          <Link href="/legal/privacy">Privacy policy</Link>
          <Link href="/legal/terms">Terms of use</Link>
        </div>
      </div>
    </footer>
  );
}
