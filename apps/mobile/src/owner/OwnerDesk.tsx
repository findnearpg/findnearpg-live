import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Booking, ListingSummary, Review } from '@findnearpg/shared';
import { assetUrl, type OwnerProfile, type OwnerSummary } from '../api';
import { useAuth } from '../auth';
import { bookingLabel, inr, longDate, ownerLabel, propertyLabel } from '../format';
import { ArrowRight, BedDouble, Building2, CalendarDays, ChevronRight, Clock, MapPin, Plus, Search, ShieldCheck, Star, X } from '../icons';
import { initials } from './OwnerFrame';

type Feedback = Review & { propertyTitle: string };
type DeskProps = {
  section: string | null;
  profile: OwnerProfile | null;
  counts?: OwnerSummary['counts'];
  properties: ListingSummary[];
  requests: Booking[];
  reviews: Feedback[];
  busy: string | null;
  notes: Record<string, string>;
  changeNote: (id: string, note: string) => void;
  decide: (item: Booking, decision: 'accept' | 'decline') => void;
  complete: (item: Booking) => void;
  submit: (id: string) => void;
  archive: (id: string) => void;
};

export function Status({ label, tone = '' }: { label: string; tone?: string }) {
  return <span className={'op-status ' + tone}>{label}</span>;
}

export function PanelTitle({ label, view }: { label: string; view?: string }) {
  const router = useRouter();
  return <div className="op-panel-title"><h2>{label}</h2>
    {view && <button className="op-link" aria-label={'View all ' + label.toLowerCase()}
      onClick={() => router.navigate(('/owner?view=' + view) as never)}>View all <ArrowRight size={15} /></button>}
  </div>;
}

export function Choices({ options, value, onChange, label }: {
  options: [string, string][]; value: string; onChange: (key: string) => void; label: string;
}) {
  return <div className="op-choices" role="group" aria-label={label}>
    {options.map(([key, text]) => <button key={key} aria-pressed={value === key}
      onClick={() => onChange(key)}>{text}</button>)}
  </div>;
}

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="op-search"><Search size={17} />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} />
  </label>;
}

export function Blank({ title, hint, reset }: { title: string; hint: string; reset?: () => void }) {
  return <div className="op-empty"><strong>{title}</strong><p>{hint}</p>
    {reset && <button className="op-link" onClick={reset}>Clear filters</button>}
  </div>;
}

function Stars({ value }: { value: number }) {
  return <span className="op-stars" role="img" aria-label={value + ' out of 5 stars'}>
    {[1,2,3,4,5].map(n => <Star key={n} size={15} color={n <= value ? '#BF7700' : '#B5BDBA'} fill={n <= value ? '#F5B638' : 'none'} />)}
  </span>;
}

function FeedbackList({ reviews }: { reviews: Feedback[] }) {
  return <>{reviews.map(review => (
    <article className="op-review" key={review.id}>
      <div className="op-row"><span className="op-avatar">{initials(review.author)}</span>
        <div className="op-grow"><strong>{review.author}</strong><small>{longDate(review.createdAt)}</small></div>
        <Stars value={review.rating} />
      </div>
      <p>{review.body}</p><small>{review.propertyTitle}</small>
    </article>
  ))}</>;
}

function Reviews({ reviews }: { reviews: Feedback[] }) {
  const [stars, setStars] = useState('all');
  const [query, setQuery] = useState('');
  const filtered = reviews.filter(r => (stars === 'all' || String(r.rating) === stars) &&
    [r.author, r.propertyTitle, r.body].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  if (!reviews.length) return <Blank title="No reviews yet" hint="Renters can review your PG after you mark a visit complete." />;
  const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  return <div className="op-review-grid">
    <section className="op-panel op-ratings"><h2>Rating breakdown</h2>
      <div className="op-score">{average.toFixed(1)} <span>/ 5</span></div>
      <Stars value={Math.round(average)} />
      <p>Based on {reviews.length} recent {reviews.length === 1 ? 'review' : 'reviews'}</p>
      {[5,4,3,2,1].map(n => {
        const count = reviews.filter(r => r.rating === n).length;
        return <button key={n} aria-pressed={stars === String(n)}
          onClick={() => setStars(stars === String(n) ? 'all' : String(n))}>
          {n}<span className="op-sr">{n === 1 ? ' star, ' : ' stars, '}</span>
          <Star size={13} /><span><i style={{ width: count * 100 / reviews.length + '%' }} /></span>
          {count}<span className="op-sr">{count === 1 ? ' review' : ' reviews'}</span>
        </button>;
      })}
    </section>
    <section className="op-panel">
      <div className="op-filter"><SearchBox label="Search reviews or properties" value={query} onChange={setQuery} />
        <button className="op-link" onClick={() => { setStars('all'); setQuery(''); }}>
          {stars === 'all' ? 'All ratings' : stars + ' stars'} · {filtered.length}{stars !== 'all' && <X size={15} />}
        </button>
      </div>
      {filtered.length ? <FeedbackList reviews={filtered} /> :
        <Blank title="No matching reviews" hint="Try another rating or property." reset={() => { setStars('all'); setQuery(''); }} />}
    </section>
  </div>;
}

function PropertyRow({ item, compact, desk }: { item: ListingSummary; compact: boolean; desk: DeskProps }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const cover = item.photos[0];
  const editable = item.status !== 'archived';
  const edit = () => router.push(('/owner/listing/' + item.id) as never);
  const preview = () => router.push(('/listing/' + item.id) as never);
  return <article className={compact ? 'op-property' : 'op-property op-card'}>
    <button className="op-property-main" onClick={editable ? edit : preview}>
      <span className="op-sr">{editable ? 'Edit property' : 'View property'}</span>
      {cover ? <img src={assetUrl(cover.url)} alt="" /> :
        <span className="op-no-image"><Building2 size={25} />No photo</span>}
      <span className="op-property-info">
        <span className="op-location"><MapPin size={13} />{item.area}, {item.city}</span>
        <strong>{item.title}</strong>
        <span className="op-property-facts">
          <b>{item.minRent ? inr(item.minRent) + '/mo' : 'Rent pending'}</b>
          <span><BedDouble size={15} />{item.availableBeds} {item.availableBeds === 1 ? 'bed' : 'beds'} free</span>
        </span>
      </span>
      <Status tone={item.status} label={propertyLabel(item.status)} />
      {compact && <span className="op-chev"><ChevronRight size={16} /></span>}
    </button>
    {!compact && <>
      {item.moderationNote && <p className="op-reason">Review note · {item.moderationNote}</p>}
      {confirm ? <div className="op-confirm">
        <p>Archive this listing? Renters will no longer see it in search.</p>
        <div className="op-actions">
          <button className="op-btn danger" disabled={!!desk.busy} onClick={() => desk.archive(item.id)}>Confirm archive</button>
          <button className="op-link" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      </div> : <div className="op-actions">
        {editable && <button className="op-btn" onClick={edit}>Edit listing</button>}
        <button className="op-btn secondary" onClick={preview}>Preview listing</button>
        {(item.status === 'draft' || item.status === 'rejected') &&
          <button className="op-link" disabled={!!desk.busy} onClick={() => desk.submit(item.id)}>Submit for review</button>}
        {(item.status === 'approved' || item.status === 'pending') &&
          <button className="op-link danger" onClick={() => setConfirm(true)}>Archive</button>}
      </div>}
    </>}
  </article>;
}

function Visits({ desk, items }: { desk: DeskProps; items: Booking[] }) {
  const [decline, setDecline] = useState('');
  return <>{items.map(item => {
    const name = item.tenantName || 'Renter';
    return <article key={item.id} className="op-visit">
      <div className="op-row">
        <span className="op-avatar">{initials(name)}</span>
        <div className="op-grow"><strong>{name}</strong>
          <small className="op-date"><CalendarDays size={14} />{item.visitAt ? longDate(item.visitAt) : 'Visit date not set'}</small>
        </div>
        <Status label={item.status === 'requested' ? 'New request' : bookingLabel(item.status)} tone={item.status} />
      </div>
      <p>{item.propertyTitle}</p>
      <small>{item.roomTypeName} · {inr(item.rentAtSubmission)}/mo</small>
      {desk.section && <small>Requested {longDate(item.createdAt)}{item.tenantPhone ? ' · ' + item.tenantPhone : ''}</small>}
      {item.message && <blockquote>{item.message}</blockquote>}
      {item.ownerNote && <p>Your note · {item.ownerNote}</p>}
      {item.status === 'requested' && <div className="op-confirm">
        <label>Note to renter (optional)
          <textarea maxLength={400} disabled={!!desk.busy} placeholder="Sent when you accept or decline"
            value={desk.notes[item.id] ?? ''} onChange={e => desk.changeNote(item.id, e.target.value)} />
        </label>
        {decline === item.id ? <div className="op-actions">
          <button className="op-btn danger" disabled={!!desk.busy} onClick={() => desk.decide(item, 'decline')}>Confirm decline</button>
          <button className="op-link" onClick={() => { desk.changeNote(item.id, ''); setDecline(''); }}>Cancel</button>
        </div> :
        <div className="op-actions">
          <button className="op-btn" disabled={!!desk.busy} onClick={() => desk.decide(item, 'accept')}>Accept visit</button>
          <button className="op-btn secondary" disabled={!!desk.busy} onClick={() => setDecline(item.id)}>Decline</button>
        </div>}
      </div>}
      {item.status === 'accepted' && <div className="op-actions">
        <button className="op-btn" disabled={!!desk.busy} onClick={() => desk.complete(item)}>Mark visit complete</button>
      </div>}
    </article>;
  })}</>;
}

function Collection({ desk }: { desk: DeskProps }) {
  const listings = desk.section === 'listings';
  const router = useRouter();
  const { status } = useLocalSearchParams<{ status?: string }>();
  const setFilter = (next: string) => router.setParams({ status: next });
  const [search, setSearch] = useState('');
  const values = listings ? desk.properties : desk.requests;
  const options = listings ? ['approved', 'pending', 'draft', 'rejected', 'archived'] as const :
    ['requested', 'accepted', 'completed', 'declined', 'cancelled'] as const;
  const filters: [string, string][] = [['all', 'All (' + values.length + ')']];
  for (const key of options) {
    const count = values.filter(item => item.status === key).length;
    if (count) filters.push([key, (listings ? propertyLabel(key as ListingSummary['status']) :
      key === 'requested' ? 'New' : bookingLabel(key as Booking['status'])) + ' (' + count + ')']);
  }
  const filter = status && filters.some(([value]) => value === status) ? status : 'all';
  const match = (status: string, text: string) => (filter === 'all' || filter === status) && text.toLowerCase().includes(search.toLowerCase().trim());
  const properties = desk.properties.filter(p => match(p.status, p.title + ' ' + p.area + ' ' + p.city));
  const visits = desk.requests.filter(r => match(r.status, r.tenantName + ' ' + r.propertyTitle + ' ' + r.roomTypeName));
  return <>
    <div className="op-tools">
      <Choices label={listings ? 'Listing status' : 'Visit status'} value={filter} options={filters} onChange={setFilter} />
      <SearchBox label={listings ? 'Search by name or locality' : 'Search by renter or PG'} value={search} onChange={setSearch} />
    </div>
    {!values.length ? <Blank title={listings ? 'No listings yet' : 'No visit requests yet'}
      hint={listings ? 'Select New listing to add your first PG.' : 'Renter requests for published PGs will appear here.'} /> :
      !(listings ? properties : visits).length ? <Blank title="No matches" hint="Try a different search or status."
        reset={() => { setFilter('all'); setSearch(''); }} /> :
      listings ? <div className="op-cards">{properties.map(item =>
        <PropertyRow key={item.id} item={item} desk={desk} compact={false} />)}</div> :
      <section className="op-panel op-visits"><Visits desk={desk} items={visits} /></section>}
  </>;
}

export function OwnerDesk(desk: DeskProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { profile, counts, section, properties, reviews, requests } = desk;
  const status = profile?.verificationStatus ?? 'draft';
  const name = profile?.businessName || user?.fullName;
  const open = (view: string, status?: string) =>
    router.navigate(('/owner?view=' + view + (status ? '&status=' + status : '')) as never);
  const returned = properties.filter(item => item.status === 'rejected').length;
  const priority = (item: Booking) => item.status === 'requested' ? 0 : item.status === 'accepted' ? 1 : 2;
  const visits = [...requests].sort((a, b) => priority(a) - priority(b)).slice(0, 3);
  const heading = section === 'listings' ? 'Your listings' : section === 'visits' ? 'Visit requests' :
    section === 'reviews' ? 'Renter reviews' : 'Welcome back, ' + user?.fullName.split(' ')[0];
  const sub = section === 'listings' ? 'Manage photos, prices and availability across your properties.' :
    section === 'visits' ? 'Confirm visits, reply to renters and mark completed visits.' :
    section === 'reviews' ? 'Feedback from renters who completed a visit.' : name;
  return <>
    <div className="op-heading">
      <div><h1>{heading}</h1>
        <div className="op-sub">{sub}
          {!section && status === 'approved' &&
            <button className="op-verified" onClick={() => router.push('/owner/verification')}>
              <ShieldCheck size={15} />Verified owner
            </button>}
        </div>
      </div>
      {(!section || section === 'listings') &&
        <button className="op-btn op-new" onClick={() => router.push('/owner/create')}><Plus size={18} />New listing</button>}
    </div>
    {section === 'reviews' ? <Reviews reviews={reviews} /> : section ? <Collection desk={desk} /> : <>
      {status !== 'approved' && <div className="op-alert">
        <ShieldCheck size={23} /><div className="op-grow"><strong>{ownerLabel(status)}</strong>
          <p>{status === 'pending' ? 'You can add properties while the team checks your details.' :
            profile?.rejectionReason || 'Verify your business so renters can contact you on published listings.'}</p></div>
        <button className="op-btn" onClick={() => router.push('/owner/verification')}>
          {status === 'draft' ? 'Complete verification' : status === 'pending' ? 'View details' : 'Update verification'}
        </button>
      </div>}
      {returned > 0 && <div className="op-alert">
        <Building2 size={23} /><div className="op-grow">
          <strong>{returned === 1 ? 'One listing needs changes' : returned + ' listings need changes'}</strong>
          <p>Read the review notes, update the details and resubmit.</p>
        </div>
        <button className="op-btn secondary" onClick={() => open('listings', 'rejected')}>Review changes</button>
      </div>}
      <div className="op-metrics">
        {([
          [Building2, 'Live listings', counts?.live ?? 0, 'listings', 'mint', 'approved'],
          [Clock, 'In review', counts?.pending ?? 0, 'listings', 'amber', 'pending'],
          [CalendarDays, 'Open requests', counts?.openRequests ?? 0, 'visits', 'blue', 'requested'],
          [Star, 'Average rating', counts?.rating == null ? '—' : Number(counts.rating).toFixed(1), 'reviews', 'purple', undefined],
        ] as const).map(([Icon, label, count, view, color, filter]) =>
          <button className={'op-metric ' + color} key={label} onClick={() => open(view, count ? filter : undefined)}>
            <span><Icon size={21} strokeWidth={1.9} /></span>
            <span><small>{label}</small><b>{count}</b></span>
          </button>)}
      </div>
      <div className={'op-dashboard' + (visits.some(item => item.status === 'requested') ? ' has-requests' : '')}>
        <section className="op-panel op-properties">
          <PanelTitle label="Your listings" view="listings" />
          {properties.length ? properties.slice(0, 4).map(item => <PropertyRow compact key={item.id} item={item} desk={desk} />) :
            <Blank title="Add your first PG" hint="Use New listing to upload photos and set room prices." />}
        </section>
        <div className="op-column">
          <section className="op-panel">
            <PanelTitle label="Visit requests" view="visits" />
            {visits.length ? <Visits desk={desk} items={visits} /> :
              <Blank title="No visits yet" hint="New requests will appear here." />}
          </section>
          <section className="op-panel">
            <PanelTitle label="Recent reviews" view="reviews" />
            {reviews.length ? <FeedbackList reviews={reviews.slice(0, 1)} /> :
              <Blank title="No reviews yet" hint="Reviews open after a completed visit." />}
          </section>
        </div>
      </div>
    </>}
  </>;
}
