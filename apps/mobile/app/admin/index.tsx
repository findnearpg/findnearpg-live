import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage, type AdminStats } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { inr, longDate } from '../../src/format';
import { useQuery } from '../../src/hooks';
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
  const router = useRouter();
  const { user, token, ready } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<string | null>(null);
  const [archiveFor, setArchiveFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const { data, loading, error, reload } = useQuery(
    async (signal) => {
      if (!token) return { queue: null, live: [], stats: null };
      const [queue, listings, support, stats] = await Promise.all([
        endpoints.adminQueue(token, signal),
        endpoints.adminListings(token, signal),
        endpoints.adminSupport(token, signal),
        endpoints.adminStats(token, signal),
      ]);
      return {
        queue,
        live: listings.items.filter((item) => item.status === 'approved'),
        tickets: support.items,
        stats,
      };
    },
    [token, ready],
  );

  const decideOwner = async (id: string, action: 'approve' | 'reject') => {
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminOwnerDecision(token, id, action, action === 'reject' ? reason.trim() || 'Did not meet verification requirements' : undefined);
      setNotice(action === 'approve' ? 'Owner approved. Contact details now show to renters.' : 'Owner rejected with a reason.');
      setRejectFor(null);
      setReason('');
      reload();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const decideListing = async (id: string, action: 'approve' | 'reject' | 'archive') => {    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.adminDecision(token, id, action, action === 'approve' ? undefined : reason.trim() || 'Does not meet listing standards');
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
        <LoadingList rows={1} />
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
          This area is restricted. Admin accounts are provisioned by an operator and cannot be
          created from the app.
        </Notice>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen title="Moderation" back>
        <LoadingList rows={2} />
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
  const owners = queue?.owners ?? [];
  const pending = queue?.properties ?? [];
  const live = data?.live ?? [];
  const events = queue?.events ?? [];
  const tickets = data?.tickets ?? [];
  const openTickets = tickets.filter((ticket) => ticket.status === 'open');

  return (
    <Screen title="Moderation" back testID="admin-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="eyebrow">Admin</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Moderation queue.
        </AppText>
        <AppText muted>
          {owners.length} owner{owners.length === 1 ? '' : 's'} and {pending.length} listing
          {pending.length === 1 ? '' : 's'} waiting. Public search shows approved listings only.
        </AppText>
      </View>

      {notice ? <Notice tone="info">{notice}</Notice> : null}

      <StatsRow stats={data?.stats ?? null} />

      <View style={{ gap: space.sm }}>
        <SectionHeading title="Owner verification" description="Approve to reveal contact details to renters." />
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
                      setRejectFor(owner.id);
                      setReason('');
                    }}
                  />
                )}
              </View>
            </Card>
          ))
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading title="Listings in review" description="Approving publishes the listing to public search." />
        {pending.length === 0 ? (
          <EmptyState title="No listings waiting" body="New and edited listings appear here before publication." />
        ) : (
          pending.map((listing) => (
            <Card key={listing.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText bold>{listing.title}</AppText>
                  <AppText muted style={{ fontSize: 13.5 }}>
                    {listing.ownerName} · {listing.area}, {listing.city} · from {inr(listing.minRent)}/mo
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
                      setRejectFor(listing.id);
                      setReason('');
                    }}
                  />
                )}
                <Button
                  label="Open public page"
                  size="small"
                  variant="ghost"
                  onPress={() => router.push(`/listing/${listing.id}`)}
                />
              </View>
            </Card>
          ))
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Published listings"
          description="Archive a listing to remove it from search. The owner keeps the record and reason."
        />
        {live.length === 0 ? (
          <EmptyState title="No published listings" body="Approved listings appear here for removal if needed." />
        ) : (
          live.slice(0, 8).map((listing) => (
            <Card key={listing.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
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
                    setArchiveFor(listing.id);
                    setReason('');
                  }}
                />
              )}
            </Card>
          ))
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Support requests"
          description={`${openTickets.length} open. Close one once it has been answered.`}
        />
        {tickets.length === 0 ? (
          <EmptyState title="No support requests" body="Messages from the help form appear here." />
        ) : (
          tickets.slice(0, 8).map((ticket) => (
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
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading title="Recent decisions" description="Who decided what, and when." />
        {events.length === 0 ? (
          <EmptyState title="No decisions recorded yet" body="Every approval, rejection and archive is logged here." />
        ) : (
          events.slice(0, 8).map((event) => (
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
      </View>

      <Button label="Back to home" variant="ghost" onPress={() => router.replace('/(tabs)')} />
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
    ['Bookings', stats.bookings],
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
            flexBasis: '30%',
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
