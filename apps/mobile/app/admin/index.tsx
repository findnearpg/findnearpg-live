import { useLocalSearchParams, useRouter } from 'expo-router';
import { workspace } from '../../src/portal';
import type { ListingSummary } from '@findnearpg/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage, type AdminQueue, type AdminStats, type AdminTicket } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { inr, longDate } from '../../src/format';
import { PropertyThumb } from '../../src/PropertyThumb';
import { AdminActivity } from '../../src/AdminActivity';
import { useQuery, useLayoutWidth } from '../../src/hooks';
import { colors, space } from '../../src/theme';
import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingList,
  Notice,
  Screen,
  SectionHeading,
} from '../../src/ui';

export default function AdminScreen() {
  const { desktop } = useLayoutWidth();
  const router = useRouter();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const section = workspace && view && ['owners', 'reviews', 'published', 'support', 'history'].includes(view) ? view : null;
  const { user, token, ready } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activity, setActivity] = useState<'reviews' | 'sessions' | null>(null);
  const [activityRevision, setActivityRevision] = useState(0);
  const [rejectFor, setRejectFor] = useState<string | null>(null);
  const [archiveFor, setArchiveFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [owners, setOwners] = useState<AdminQueue['owners']>([]);
  const [ownersCursor, setOwnersCursor] = useState<string | null>(null);
  const [pendingListings, setPendingListings] = useState<AdminQueue['properties']>([]);
  const [pendingCursor, setPendingCursor] = useState<string | null>(null);
  const [live, setLive] = useState<ListingSummary[]>([]);
  const [liveCursor, setLiveCursor] = useState<string | null>(null);
  const [archived, setArchived] = useState<ListingSummary[]>([]);
  const [archivedCursor, setArchivedCursor] = useState<string | null>(null);
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [ticketsCursor, setTicketsCursor] = useState<string | null>(null);
  const [supportFilter, setSupportFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [paging, setPaging] = useState<string | null>(null);

  const { data, loading, error, reload } = useQuery(
    async (signal) => {
      if (!token || user?.role !== 'admin') return { queue: null, live: [], stats: null, activityRevision };
      const [queue, listings, archivedListings, support, stats] = await Promise.all([
        endpoints.adminQueue(token, signal),
        endpoints.adminListings(token, signal),
        endpoints.adminListings(token, signal, undefined, 'archived'),
        endpoints.adminSupport(token, signal, undefined, supportFilter),
        endpoints.adminStats(token, signal),
      ]);
      return {
        activityRevision,
        queue,
        live: listings.items,
        liveCursor: listings.nextCursor,
        archived: archivedListings.items,
        archivedCursor: archivedListings.nextCursor,
        tickets: support.items,
        ticketsCursor: support.nextCursor,
        stats,
      };
    },
    [token, ready, user?.role, supportFilter, activityRevision],
  );

  useEffect(() => {
    setOwners(data?.queue?.owners ?? []);
    setOwnersCursor(data?.queue?.ownersNextCursor ?? null);
    setPendingListings(data?.queue?.properties ?? []);
    setPendingCursor(data?.queue?.propertiesNextCursor ?? null);
    setLive(data?.live ?? []);
    setLiveCursor(data?.liveCursor ?? null);
    setArchived(data?.archived ?? []);
    setArchivedCursor(data?.archivedCursor ?? null);
    setTickets(data?.tickets ?? []);
    setTicketsCursor(data?.ticketsCursor ?? null);
  }, [data]);

  const loadMore = async (kind: 'owners' | 'pending' | 'live' | 'archived' | 'tickets') => {
    if (!token || paging) return;
    const cursor = { owners: ownersCursor, pending: pendingCursor, live: liveCursor, archived: archivedCursor, tickets: ticketsCursor }[kind];
    if (!cursor) return;
    setPaging(kind);
    try {
      if (kind === 'owners') {
        const page = await endpoints.adminQueue(token, undefined, { owner: cursor });
        setOwners((current) => [...current, ...page.owners]);
        setOwnersCursor(page.ownersNextCursor);
      } else if (kind === 'pending') {
        const page = await endpoints.adminQueue(token, undefined, { property: cursor });
        setPendingListings((current) => [...current, ...page.properties]);
        setPendingCursor(page.propertiesNextCursor);
      } else if (kind === 'live') {
        const page = await endpoints.adminListings(token, undefined, cursor);
        setLive((current) => [...current, ...page.items]);
        setLiveCursor(page.nextCursor);
      } else if (kind === 'archived') {
        const page = await endpoints.adminListings(token, undefined, cursor, 'archived');
        setArchived((current) => [...current, ...page.items]);
        setArchivedCursor(page.nextCursor);
      } else {
        const page = await endpoints.adminSupport(token, undefined, cursor, supportFilter);
        setTickets((current) => [...current, ...page.items]);
        setTicketsCursor(page.nextCursor);
      }
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setPaging(null);
    }
  };

  const decideOwner = async (id: string, action: 'approve' | 'reject') => {
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminOwnerDecision(
        token,
        id,
        action,
        action === 'reject' ? reason.trim() : undefined,
      );
      setNotice(
        action === 'approve'
          ? 'Owner approved. Contact details now show to renters.'
          : 'Owner rejected with a reason.',
      );
      setRejectFor(null);
      setReason('');
      reload();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const decideListing = async (id: string, action: 'approve' | 'reject' | 'archive') => {
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminDecision(token, id, action, action === 'approve' ? undefined : reason.trim());
      setNotice(
        action === 'approve'
          ? 'Listing approved and published to search.'
          : action === 'reject'
            ? 'Listing rejected with a reason for the owner.'
            : 'Listing archived and removed from search.',
      );
      setRejectFor(null);
      setArchiveFor(null);
      setReason('');
      reload();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const restoreListing = async (id: string) => {
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminRestoreListing(token, id);
      setNotice('Listing restored and published to search.');
      reload();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const setTicketStatus = async (id: string, status: 'open' | 'closed') => {
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminSupportStatus(token, id, status);
      setNotice(status === 'closed' ? 'Support request closed.' : 'Support request reopened.');
      reload();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  if (!ready) {
    return (
      <Screen title="Moderation">
        <LoadingList layout="summary" label="Loading administration dashboard" rows={1} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Moderation" back testID="admin-screen">
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Moderation.
        </AppText>
        <AppText muted>Sign in with an admin account to review owners and listings.</AppText>
        <Button label="Admin sign in" onPress={() => router.push(signInPath('/admin') as never)} />
      </Screen>
    );
  }

  if (user.role !== 'admin') {
    return (
      <Screen title="Moderation" back testID="admin-screen">
        <Notice tone="warning" title="Admin access only">
          This area is restricted. Admin accounts are provisioned by an operator and cannot be created
          from the app.
        </Notice>
      </Screen>
    );
  }

  // Retire stale activity controls immediately, even if the query's loading updates are batched.
  if (loading || (data && data.activityRevision !== activityRevision)) {
    return (
      <Screen title="Moderation" back>
        <LoadingList layout="summary" label="Loading administration dashboard" rows={2} />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen title="Moderation" back>
        <ErrorState title="The moderation queue did not load" message={error} onRetry={reload} />
      </Screen>
    );
  }

  const queue = data?.queue;
  const events = queue?.events ?? [];

  return (
    <Screen key={section} wide title="Moderation" back testID="admin-screen">
      {!section && <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="eyebrow">Admin</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {workspace ? 'Moderation overview' : 'Moderation queue.'}
        </AppText>
        <AppText muted>
          {data?.stats?.pendingOwners ?? owners.length} owners and {data?.stats?.pendingListings ?? pendingListings.length} listings waiting. Public search shows approved listings only.
        </AppText>
      </View>}

      {notice ? <Notice tone="info">{notice}</Notice> : null}

      {!section && <StatsRow stats={data?.stats ?? null} />}
      {token && (!section || section === 'history') && <View style={{ gap: space.sm }}>
        <Button label={activity === 'reviews' ? 'Close renter reviews' : 'Manage renter reviews'} variant="secondary"
          onPress={() => setActivity(activity === 'reviews' ? null : 'reviews')} />
        <Button label={activity === 'sessions' ? 'Close active sessions' : 'Manage active sessions'} variant="secondary"
          onPress={() => setActivity(activity === 'sessions' ? null : 'sessions')} />
        {activity && <AdminActivity key={activity} token={token} kind={activity}
          onChange={message => { setNotice(message); setActivityRevision(value => value + 1); }} />}
      </View>}
      {!section && data?.stats?.inventory && (
        <Card>
          <AppText variant="subtitle">Search visibility</AppText>
          <AppText>{data.stats.inventory.searchable} non-demo listings in search · {data.stats.inventory.available} with beds available</AppText>
          <AppText muted>{data.stats.inventory.drafts} drafts · {data.stats.inventory.returned} returned for changes · {data.stats.inventory.missingRooms} approved without rooms</AppText>
          {data.stats.inventory.searchable === 0 && (
            <AppText>Check owner verification and the moderation queue. An approved listing needs a room type before it can appear in search.</AppText>
          )}
        </Card>
      )}

      {(!section || section === 'owners' || section === 'reviews') &&
      <View style={{ flexDirection: desktop ? 'row' : 'column', gap: space.lg }}>
        {(!section || section === 'owners') && <View style={{ gap: space.sm, flex: desktop ? 1 : undefined }}>
          <SectionHeading
            title="Owner verification"
            description="Approve to reveal contact details to renters."
          />
          {owners.length === 0 ? (
            <EmptyState title="No owners waiting" body="New owner verification requests appear here." />
          ) : (
            owners.map((owner) => (
              <Card key={owner.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText bold>{owner.businessName}</AppText>
                    <AppText muted style={{ fontSize: 13.5 }}>
                      {owner.fullName} · {owner.email}
                    </AppText>
                    <AppText muted style={{ fontSize: 13 }}>
                      {owner.contactPhone} · {owner.area}, {owner.city} · submitted{' '}
                      {longDate(owner.submittedAt)}
                    </AppText>
                  </View>
                  <Badge label="Pending" tone="warning" />
                </View>
                {owner.bio ? <AppText style={{ fontSize: 14 }}>{owner.bio}</AppText> : null}
                {owner.documents.length > 0 ? (
                  <View style={{ gap: 4 }}>
                    <AppText bold style={{ fontSize: 13 }}>
                      Verification documents
                    </AppText>
                    {owner.documents.map((doc) => (
                      <AppText key={doc.id} muted style={{ fontSize: 13 }}>
                        · {doc.docType}: {doc.reference} · {longDate(doc.createdAt)}
                      </AppText>
                    ))}
                  </View>
                ) : (
                  <AppText muted style={{ fontSize: 13 }}>
                    No verification documents submitted.
                  </AppText>
                )}
                {rejectFor === owner.id ? (
                  <Field
                    label="Rejection reason"
                    hint="The owner sees this. Be specific about what to fix."
                    value={reason}
                    onChangeText={setReason}
                    multiline
                    maxLength={400}
                  />
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button
                    label="Approve owner"
                    size="small"
                    loading={busy === owner.id}
                    onPress={() => decideOwner(owner.id, 'approve')}
                  />
                  {rejectFor === owner.id ? (
                    <Button
                      label="Confirm rejection"
                      disabled={!reason.trim() || !!busy}
                      size="small"
                      variant="danger"
                      onPress={() => decideOwner(owner.id, 'reject')}
                    />
                  ) : (
                    <Button
                      label="Reject"
                      size="small"
                      variant="danger"
                      onPress={() => {
                        setArchiveFor(null);
                        setRejectFor(owner.id);
                        setReason('');
                      }}
                    />
                  )}
                </View>
              </Card>
            ))
          )}
          {ownersCursor ? (
            <Button label="Load older owner requests" variant="secondary" loading={paging === 'owners'} disabled={!!paging} onPress={() => void loadMore('owners')} />
          ) : null}
        </View>}

        {(!section || section === 'reviews') && <View style={{ gap: space.sm, flex: desktop ? 1 : undefined }}>
          <SectionHeading
            title="Listings in review"
            description="Approving publishes the listing to public search."
          />
          {pendingListings.length === 0 ? (
            <EmptyState
              title="No listings waiting"
              body="New and edited listings appear here before publication."
            />
          ) : (
            pendingListings.map((listing) => (
              <Card key={listing.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <PropertyThumb listing={listing} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText bold>{listing.title}</AppText>
                    <AppText variant="small">{listing.pin
                      ? 'Check address against pin ' + listing.pin.lat.toFixed(5) + ', ' + listing.pin.lng.toFixed(5)
                      : 'No map pin supplied'}</AppText>
                    <AppText muted style={{ fontSize: 13.5 }}>
                      {listing.ownerName} · {listing.area}, {listing.city} · from {inr(listing.minRent)}
                      /mo
                    </AppText>
                    <AppText muted style={{ fontSize: 13 }}>
                      {listing.availableBeds} beds free · {listing.photos.length} photo
                      {listing.photos.length === 1 ? '' : 's'}
                    </AppText>
                  </View>
                  <Badge label="Pending" tone="warning" />
                </View>
                {rejectFor === listing.id ? (
                  <Field
                    label="Rejection reason"
                    hint="The owner sees this on their dashboard."
                    value={reason}
                    onChangeText={setReason}
                    multiline
                    maxLength={400}
                  />
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button
                    label="Approve listing"
                    size="small"
                    loading={busy === listing.id}
                    onPress={() => decideListing(listing.id, 'approve')}
                  />
                  {rejectFor === listing.id ? (
                    <Button
                      label="Confirm rejection"
                      disabled={!reason.trim() || !!busy}
                      size="small"
                      variant="danger"
                      onPress={() => decideListing(listing.id, 'reject')}
                    />
                  ) : (
                    <Button
                      label="Reject"
                      size="small"
                      variant="danger"
                      onPress={() => {
                        setArchiveFor(null);
                        setRejectFor(listing.id);
                        setReason('');
                      }}
                    />
                  )}
                  <Button
                    label="Preview listing"
                    size="small"
                    variant="ghost"
                    onPress={() => router.push(`/listing/${listing.id}`)}
                  />
                </View>
              </Card>
            ))
          )}
          {pendingCursor ? (
            <Button label="Load older listing reviews" variant="secondary" loading={paging === 'pending'} disabled={!!paging} onPress={() => void loadMore('pending')} />
          ) : null}
        </View>}
      </View>}
      {(!section || section === 'published') && <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Published listings"
          description="Archive a listing to remove it from search. The owner keeps the record and reason."
        />
        {live.length === 0 ? (
          <EmptyState
            title="No published listings"
            body="Approved listings appear here for removal if needed."
          />
        ) : (
          live.map((listing) => (
            <Card key={listing.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <PropertyThumb listing={listing} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText bold>{listing.title}</AppText>
                  <AppText muted style={{ fontSize: 13.5 }}>
                    {listing.area}, {listing.city} · {listing.availableBeds} beds free
                  </AppText>
                </View>
                <Badge label="Live" tone="success" />
              </View>
              {archiveFor === listing.id ? (
                <Field
                  label="Archive reason"
                  hint="Kept in the moderation history."
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  maxLength={400}
                />
              ) : null}
              {archiveFor === listing.id ? (
                <Button
                  label="Confirm archive"
                  disabled={!reason.trim() || !!busy}
                  size="small"
                  variant="danger"
                  onPress={() => decideListing(listing.id, 'archive')}
                />
              ) : (
                <Button
                  label="Archive listing"
                  size="small"
                  variant="danger"
                  onPress={() => {
                    setRejectFor(null);
                    setArchiveFor(listing.id);
                    setReason('');
                  }}
                />
              )}
            </Card>
          ))
        )}
        {liveCursor ? (
          <Button label="Load older published listings" variant="secondary" loading={paging === 'live'} disabled={!!paging} onPress={() => void loadMore('live')} />
        ) : null}
      </View>}

      {(!section || section === 'published') && <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Archived listings"
          description="Restore an archived listing to public search. The owner must still be approved."
        />
        {archived.length === 0 ? (
          <EmptyState title="No archived listings" body="Listings archived by an admin or owner appear here." />
        ) : (
          archived.map((listing) => (
            <Card key={listing.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <PropertyThumb listing={listing} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText bold>{listing.title}</AppText>
                  <AppText muted style={{ fontSize: 13.5 }}>
                    {listing.area}, {listing.city} · {listing.availableBeds} beds free
                  </AppText>
                </View>
                <Badge label="Archived" tone="warning" />
              </View>
              <Button
                label="Restore listing"
                size="small"
                variant="secondary"
                loading={busy === listing.id}
                disabled={!!busy}
                onPress={() => restoreListing(listing.id)}
              />
            </Card>
          ))
        )}
        {archivedCursor ? (
          <Button label="Load older archived listings" variant="secondary" loading={paging === 'archived'} disabled={!!paging} onPress={() => void loadMore('archived')} />
        ) : null}
      </View>}

      {(!section || section === 'support') && <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Support requests"
          description={`${data?.stats?.openSupport ?? 0} open. Close one once it has been answered.`}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['all', 'open', 'closed'] as const).map((filter) => (
            <Button
              key={filter}
              label={filter === 'all' ? 'All requests' : `${filter[0]!.toUpperCase()}${filter.slice(1)} requests`}
              size="small"
              variant={supportFilter === filter ? 'primary' : 'secondary'}
              onPress={() => setSupportFilter(filter)}
            />
          ))}
        </View>
        {tickets.length === 0 ? (
          <EmptyState title="No support requests" body="Messages from the help form appear here." />
        ) : (
          tickets.map((ticket) => (
            <Card key={ticket.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText bold>
                    {ticket.category} · {ticket.email}
                  </AppText>
                  <AppText muted style={{ fontSize: 13 }}>
                    {longDate(ticket.createdAt)} · ref {ticket.id.slice(0, 8).toUpperCase()}
                  </AppText>
                </View>
                <Badge
                  label={ticket.status === 'open' ? 'Open' : 'Closed'}
                  tone={ticket.status === 'open' ? 'warning' : 'success'}
                />
              </View>
              <AppText style={{ fontSize: 14 }}>{ticket.message}</AppText>
              <Button
                label={ticket.status === 'open' ? 'Close request' : 'Reopen request'}
                size="small"
                variant="secondary"
                loading={busy === ticket.id}
                onPress={() => setTicketStatus(ticket.id, ticket.status === 'open' ? 'closed' : 'open')}
              />
            </Card>
          ))
        )}
        {ticketsCursor ? (
          <Button label="Load older support requests" variant="secondary" loading={paging === 'tickets'} disabled={!!paging} onPress={() => void loadMore('tickets')} />
        ) : null}
      </View>}

      {(!section || section === 'history') && <View style={{ gap: space.sm }}>
        <SectionHeading title="Recent decisions" description="Who decided what, and when." />
        {events.length === 0 ? (
          <EmptyState
            title="No decisions recorded yet"
            body="Every approval, rejection and archive is logged here."
          />
        ) : (
          events.map((event) => (
            <View
              key={event.id}
              style={{
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                paddingVertical: 8,
                gap: 2,
              }}
            >
              <AppText style={{ fontSize: 14 }}>
                <AppText bold>{event.action}</AppText> · {event.entityType} {event.entityId.slice(0, 8)}
              </AppText>
              <AppText muted style={{ fontSize: 12.5 }}>
                {event.actor} · {longDate(event.createdAt)}
                {event.reason ? ` · ${event.reason}` : ''}
              </AppText>
            </View>
          ))
        )}
      </View>}

      {!workspace && <Button label="Back to home" variant="ghost" onPress={() => router.replace('/(tabs)')} />}
      <View style={{ height: space.sm }} />
    </Screen>
  );
}

function StatsRow({ stats }: { stats: AdminStats | null }) {
  if (!stats) return null;
  const items: [string, number][] = [
    ['Tenants', stats.tenants],
    ['Owners', stats.owners],
    ['Owners pending', stats.pendingOwners],
    ['Live listings', stats.liveListings],
    ['Listings pending', stats.pendingListings],
    ['Visit requests', stats.bookings],
    ['Open support', stats.openSupport],
  ];
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
      }}
      accessibilityRole="text"
      accessibilityLabel={`Platform stats: ${items.map(([label, value]) => `${label} ${value}`).join(', ')}`}
    >
      {items.map(([label, value]) => (
        <View
          key={label}
          style={{
            flexGrow: 1,
            flexBasis: workspace ? 114 : '30%',
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 12,
            padding: 10,
            gap: 2,
          }}
        >
          <AppText variant="display" style={{ fontSize: 20, lineHeight: 26 }}>
            {value}
          </AppText>
          <AppText muted style={{ fontSize: 12 }}>
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}
