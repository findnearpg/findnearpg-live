import { SignOutButton } from '../../src/SignOutButton';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { workspace } from '../../src/portal';
import { OwnerDesk } from '../../src/owner/OwnerDesk';
import type { Booking, PropertyStatus } from '@findnearpg/shared';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { bookingLabel, inr, longDate, ownerLabel, propertyLabel } from '../../src/format';
import { PropertyThumb } from '../../src/PropertyThumb';
import { useQuery, useLayoutWidth } from '../../src/hooks';
import { colors, radii, space } from '../../src/theme';
import {
  AppText,
  Badge,
  Button,
  ConfirmButton,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingList,
  Notice,
  Screen,
  SectionHeading,
} from '../../src/ui';

const PROPERTY_TONE: Record<PropertyStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  draft: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  archived: 'neutral',
};

export default function OwnerDashboardScreen() {
  const { desktop } = useLayoutWidth();
  const router = useRouter();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const section = view && ['visits', 'listings', 'reviews'].includes(view) ? view : null;
  const loadingLabel = section ? 'Loading ' + section : 'Loading owner dashboard';
  const { user, token, ready } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data, loading, error, reload } = useQuery(
    async (signal) => {
      if (!token || user?.role !== 'owner') {
        return { ownerId: null, section, profile: null, dashboard: null, properties: [], reviews: [], visits: undefined };
      }
      const [profile, dashboard, properties, reviews, visits] = await Promise.all([
        endpoints.ownerProfile(token, signal),
        !section ? endpoints.ownerDashboard(token, signal) : null,
        !section || section === 'listings' ? endpoints.ownerProperties(token, signal) : { items: [] },
        !section || section === 'reviews' ? endpoints.ownerReviews(token, signal) : { items: [] },
        section === 'visits' ? endpoints.ownerBookings(token, signal) : null,
      ]);
      return { ownerId: user.id, section, ...profile, dashboard, properties: properties.items, reviews: reviews.items, visits: visits?.items };
    },
    [token, ready, user?.role, user?.id, section],
  );

  const pulled = useRef(new WeakSet<object>());
  if (!ready) {
    return (
      <Screen title="Owner dashboard">
        <LoadingList layout={section ? 'rows' : 'summary'} label={loadingLabel} rows={2} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Owner dashboard" back testID="owner-screen">
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Run a PG? Start here.
        </AppText>
        <AppText muted>
          Sign in with an owner account to manage listings, verification and visit requests.
        </AppText>
        <Button label="Owner sign in" onPress={() => router.push(signInPath('/owner') as never)} />
        <Button
          label="Create an owner account"
          variant="secondary"
          onPress={() => router.push('/auth/sign-up?role=owner&next=%2Fowner' as never)}
        />
      </Screen>
    );
  }

  if (user.role !== 'owner') {
    return (
      <Screen title="Owner dashboard" back testID="owner-screen">
        <Notice tone="warning" title="Owner account needed">
          You are signed in as {user.role === 'tenant' ? 'a renter' : 'an admin'}. Listing tools live on
          owner accounts, so this dashboard cannot show or change listings for this session.
        </Notice>
        <Button
          label="Create an owner account"
          onPress={() => router.push('/auth/sign-up?role=owner&next=%2Fowner' as never)}
        />
      </Screen>
    );
  }

  const current = data?.ownerId === user.id && data.section === section;
  if (!error && (!current || (loading && !pulled.current.has(data)))) {
    return (
      <Screen title="Owner dashboard" back>
        <LoadingList layout={section ? 'rows' : 'summary'} label={loadingLabel} rows={2} />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen title="Owner dashboard" back>
        <ErrorState title="Dashboard did not load" message={error} onRetry={reload} />
      </Screen>
    );
  }

  const profile = data?.profile ?? null;
  const counts = data?.dashboard?.counts;
  const allRequests = data?.visits ?? data?.dashboard?.recentRequests ?? [];
  const requests = !workspace && !section ? allRequests.filter(r => r.status === 'requested' || r.status === 'accepted').slice(0, 3) : allRequests;
  const properties = data?.properties ?? [];
  const reviews = data?.reviews ?? [];

  const decide = async (booking: Booking, action: 'accept' | 'decline') => {
    setFailed(false);
    if (!token) return;
    setBusy(booking.id);
    setNotice(null);
    try {
      await endpoints.bookingDecision(
        token,
        booking.id,
        action,
        notes[booking.id]?.trim() || undefined,
      );
      setNotice(
        action === 'accept'
          ? `Visit confirmed for ${booking.tenantName ?? 'the renter'}. They can see it in My Bookings.`
          : `Request declined. ${notes[booking.id]?.trim() ? 'Your note was sent.' : ''}`,
      );
      setNotes((prev) => ({ ...prev, [booking.id]: '' }));
      reload();
    } catch (caught) {
      setFailed(true);
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const complete = async (booking: Booking) => {
    setFailed(false);
    if (!token) return;
    setBusy(booking.id);
    setNotice(null);
    try {
      await endpoints.completeBooking(token, booking.id);
      setNotice('Visit marked complete. The renter can now review this PG.');
      reload();
    } catch (caught) {
      setFailed(true);
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const submitForReview = async (id: string) => {
    setFailed(false);
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.submitProperty(token, id);
      setNotice('Listing sent for moderation. It appears in search once an admin approves it.');
      reload();
    } catch (caught) {
      setFailed(true);
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const archive = async (id: string) => {
    setFailed(false);
    if (!token) return;
    setBusy(id);
    setNotice(null);
    try {
      await endpoints.archiveProperty(token, id);
      setNotice('Listing archived. It no longer appears in search.');
      reload();
    } catch (caught) {
      setFailed(true);
      setNotice(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  if (workspace) {
    return (
      <Screen key={section} wide title="Owner dashboard" testID="owner-screen">
        {notice && <Notice tone={failed ? 'danger' : 'success'}>{notice}</Notice>}
        <OwnerDesk section={section} profile={profile} counts={counts} properties={properties}
          requests={requests} reviews={reviews} busy={busy} notes={notes}
          changeNote={(id, note) => setNotes(prev => ({ ...prev, [id]: note }))}
          decide={decide} complete={complete} submit={submitForReview} archive={archive} />
      </Screen>
    );
  }

  return (
    <Screen key={section} wide onRefresh={busy ? undefined : () => {
        if (loading) return;
        if (data) pulled.current.add(data);
        reload();
      }}
      refreshing={loading} title={section === 'reviews' ? 'Renter reviews' : undefined} back={section === 'reviews'} testID="owner-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>

        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {section === 'listings' ? 'My listings' : section === 'visits' ? 'Visits' : section === 'reviews' ? 'Reviews' : profile?.businessName || user.fullName}
        </AppText>
        <AppText muted>
          {profile?.area
            ? `${profile.area}, ${profile.city} · ${ownerLabel(profile.verificationStatus)}`
            : 'Add your PG details and verification information to start listing.'}
        </AppText>
      </View>

      {notice ? <Notice tone="info">{notice}</Notice> : null}

      {!section && (!profile || profile.verificationStatus === 'draft' ? (
        <Card style={{ gap: space.sm, padding: space.lg }}>
          <AppText variant="subtitle">Step 1 · Verify your ownership</AppText>
          <AppText muted>
            Add your business details and one document reference. An admin reviews every owner before
            contact details appear to renters.
          </AppText>
          <Button label="Complete verification" onPress={() => router.push('/owner/verification')} />
        </Card>
      ) : profile.verificationStatus === 'pending' ? (
        <Notice tone="warning" title="Verification in review">
          Submitted {longDate(profile.submittedAt)}. Listings can be drafted now; contact details stay
          hidden until an admin approves your profile.
        </Notice>
      ) : profile.verificationStatus === 'rejected' ? (
        <Notice
          tone="danger"
          title="Verification needs changes"
          action={
            <Button
              label="Update verification"
              size="small"
              onPress={() => router.push('/owner/verification')}
            />
          }
        >
          {profile.rejectionReason ?? 'An admin asked for updated details.'}
        </Notice>
      ) : (
        <Notice tone="success" title="Verified owner">
          Approved {longDate(profile.verifiedAt)}. Your contact details are visible on published
          listings.
        </Notice>
      ))}

      {counts && !section ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {[
            { label: 'Live listings', value: counts.live, hint: 'Approved and visible in search' },
            { label: 'In review', value: counts.pending, hint: 'Waiting for admin approval' },
            { label: 'Draft or fixes', value: counts.drafts, hint: 'Not submitted yet' },
            { label: 'Open requests', value: counts.openRequests, hint: 'Awaiting your decision' },
          ].map((stat) => (
            <View
              key={stat.label}
              style={{
                flexGrow: 1,
                flexBasis: 135,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                borderRadius: radii.md,
                padding: space.md,
                gap: 2,
              }}
            >
              <AppText variant="display" style={{ fontSize: 28, lineHeight: 34 }}>
                {stat.value}
              </AppText>
              <AppText bold style={{ fontSize: 13.5 }}>
                {stat.label}
              </AppText>
              <AppText muted style={{ fontSize: 12 }}>
                {stat.hint}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {!section && <View style={{ gap: 10 }}>
        <Button label="New listing" onPress={() => router.push('/owner/create')} />
        <Button variant="secondary" label={counts?.rating ? 'Renter reviews · ' + counts.rating + '/5' : 'Renter reviews'} onPress={() => router.push('/owner?view=reviews')} />
      </View>}
      {section !== 'reviews' && <View style={{ flexDirection: desktop ? 'row' : 'column', gap: space.lg }}>
        {(!section || section === 'visits') && <View style={{ gap: space.sm, flex: desktop ? 1 : undefined }}>
          <SectionHeading
            title="Visit requests"
            description="Accept, decline or mark a visit complete. Renters see the result immediately."
          />
          {requests.length === 0 ? (
            <EmptyState
              title="No visit requests yet"
              body="When a renter requests a visit on one of your approved listings, it appears here."
            />
          ) : (
            requests.map((booking) => (
              <Card key={booking.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText bold>{booking.tenantName ?? 'Renter'}</AppText>
                    <AppText muted style={{ fontSize: 13.5 }}>
                      {booking.propertyTitle} · {booking.roomTypeName}
                    </AppText>
                  </View>
                  <Badge
                    label={bookingLabel(booking.status)}
                    tone={
                      booking.status === 'requested'
                        ? 'warning'
                        : booking.status === 'accepted'
                          ? 'success'
                          : booking.status === 'declined'
                            ? 'danger'
                            : 'neutral'
                    }
                  />
                </View>
                <AppText muted style={{ fontSize: 13 }}>
                  Visit {longDate(booking.visitAt)} · Sent {longDate(booking.createdAt)} · Rent at
                  request {inr(booking.rentAtSubmission)}/mo
                </AppText>
                {booking.message ? (
                  <AppText style={{ fontSize: 14 }}>“{booking.message}”</AppText>
                ) : null}

                {booking.status === 'requested' ? (
                  <View style={{ gap: space.sm }}>
                    <Field
                      label="Note for this request"
                      hint="Optional. Sent to the renter when you accept or decline."
                      placeholder="Add meeting instructions or explain your decision…"
                      value={notes[booking.id] ?? ''}
                      onChangeText={(value) => setNotes((prev) => ({ ...prev, [booking.id]: value }))}
                      multiline
                      maxLength={400}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <Button
                        label="Accept visit"
                        size="small"
                        loading={busy === booking.id}
                        onPress={() => decide(booking, 'accept')}
                      />
                      <Button
                        label="Decline"
                        size="small"
                        variant="danger"
                        onPress={() => decide(booking, 'decline')}
                      />
                    </View>
                  </View>
                ) : null}
                {booking.status === 'accepted' ? (
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      label="Mark visit complete"
                      size="small"
                      loading={busy === booking.id}
                      onPress={() => complete(booking)}
                    />
                  </View>
                ) : null}
              </Card>
            ))
          )}
        </View>}

        {section === 'listings' && <View style={{ gap: space.sm, flex: desktop ? 1 : undefined }}>
          <SectionHeading
            title="Your listings"
            description="New listings and edits go through moderation before renters see them."
            action={
              <Button label="New listing" size="small" onPress={() => router.push('/owner/create')} />
            }
          />
          {properties.length === 0 ? (
            <EmptyState
              title="No listings yet"
              body="Add photos, rooms and sharing prices. You can save a draft and submit it when ready."
              actionLabel="Create your first listing"
              onAction={() => router.push('/owner/create')}
            />
          ) : (
            properties.map((property) => (
              <Card key={property.id} style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <PropertyThumb listing={property} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="subtitle" style={{ fontSize: 18 }}>
                      {property.title}
                    </AppText>
                    <AppText muted style={{ fontSize: 13.5 }}>
                      {property.area}, {property.city} · from {inr(property.minRent)}/mo ·{' '}
                      {property.availableBeds} beds free
                    </AppText>
                  </View>
                  <Badge label={propertyLabel(property.status)} tone={PROPERTY_TONE[property.status]} />
                </View>
                {property.moderationNote ? (
                  <Notice tone={property.status === 'rejected' ? 'danger' : 'info'}>
                    Admin note: {property.moderationNote}
                  </Notice>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button
                    label="Edit listing"
                    size="small"
                    onPress={() => router.push(`/owner/listing/${property.id}`)}
                  />
                  {property.status === 'draft' || property.status === 'rejected' ? (
                    <Button
                      label="Submit for review"
                      size="small"
                      loading={busy === property.id}
                      onPress={() => submitForReview(property.id)}
                    />
                  ) : null}
                  {property.status === 'approved' || property.status === 'pending' ? (
                    <ConfirmButton
                      confirmLabel="Confirm archive"
                      label="Archive"
                      size="small"
                      variant="danger"
                      onPress={() => archive(property.id)}
                    />
                  ) : null}
                  <Button
                    label={!workspace && property.status === 'approved' ? 'View public page' : 'Preview listing'}
                    size="small"
                    variant="secondary"
                    onPress={() => router.push(`/listing/${property.id}`)}
                  />
                </View>
              </Card>
            ))
          )}
        </View>}
      </View>}
      {section === 'reviews' && <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Recent reviews"
          description="Only renters whose visit you marked complete can review this PG."
        />
        {reviews.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            body="Complete a visit from Visit requests and the renter can publish a review here."
          />
        ) : (
          (section ? reviews : reviews.slice(0, 5)).map((review) => (
            <Card key={review.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppText bold style={{ flex: 1 }}>
                  {review.propertyTitle}
                </AppText>
                <Badge label={`${review.rating}/5`} tone="accent" />
              </View>
              <AppText muted style={{ fontSize: 12.5 }}>
                {review.author} · {longDate(review.createdAt)}
              </AppText>
              <AppText style={{ fontSize: 14 }}>{review.body}</AppText>
            </Card>
          ))
        )}
      </View>}

      {!section && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: space.sm }}>
        <Button
          label={counts && counts.unread > 0 ? `Notifications · ${counts.unread} new` : 'Notifications'}
          variant="secondary"
          size="small"
          onPress={() => router.push('/notifications')}
        />
        <Button
          label="Owner verification"
          variant="secondary"
          size="small"
          onPress={() => router.push('/owner/verification')}
        />
        <Button
          label="Owner plans"
          variant="secondary"
          size="small"
          onPress={() => router.push('/owner/plan')}
        />
        <SignOutButton variant="ghost" size="small" />
      </View>}
    </Screen>
  );
}
