import { SignOutButton } from '../../src/SignOutButton';
import { useRouter } from 'expo-router';
import type { Booking, BookingStatus } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { bookingLabel, inr, longDate, visitOptions } from '../../src/format';
import { isUnauthorized, useQuery } from '../../src/hooks';
import { colors, radii, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import { legacyWebApi, nativeRole } from '../../src/portal';
import { GuestPrompt } from '../../src/renter/GuestPrompt';
import {
  AppText,
  Badge,
  Button,
  ConfirmButton,
  Chip,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingList,
  Notice,
  Screen,
  Segmented,
} from '../../src/ui';

const STATUS_TONE: Record<BookingStatus, 'accent' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  requested: 'warning',
  accepted: 'success',
  declined: 'danger',
  completed: 'success',
  cancelled: 'neutral',
};

function BookingsContent() {
  const mobile = nativeRole === 'tenant';
  const [section, setSection] = useState<'all' | 'active' | 'past'>('all');
  const router = useRouter();
  const { user, token, ready } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [change, setChange] = useState<{ id: string; day: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewed, setReviewed] = useState<string[]>([]);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const { data, loading, error, reload } = useQuery(
    (signal) => (token ? endpoints.bookings(token, signal) : Promise.resolve({ items: [] })),
    [token, ready],
  );

  const items = data?.items ?? [];
  const visible = items.filter(item => {
    const active = item.status === 'requested' || item.status === 'accepted';
    return section === 'all' || (section === 'active' ? active : !active);
  });

  const cancel = async (booking: Booking) => {
    if (!token) return;
    setBusyId(booking.id);
    setNotice(null);
    try {
      await endpoints.cancelBooking(token, booking.id);
      setNotice(`Cancelled your request for ${booking.propertyTitle}.`);
      reload();
    } catch (caught) {
      if (isUnauthorized(caught)) {
        setNotice('Your session expired. Sign in again to manage bookings.');
      } else {
        setNotice(errorMessage(caught));
      }
    } finally {
      setBusyId(null);
    }
  };

  const reschedule = async (id: string) => {
    if (!token || busyId || change?.id !== id || !change.day) return;
    setBusyId(id);
    setNotice(null);
    try {
      await endpoints.rescheduleBooking(token, id, change.day);
      setNotice(`Requested ${longDate(change.day)}. The owner still needs to confirm the new visit.`);
    } catch (caught) {
      setNotice(errorMessage(caught) + ' Check your visit requests before trying again.');
    } finally {
      setBusyId(null);
      setChange(null);
      reload();
    }
  };

  const submitReview = async (booking: Booking) => {
    if (!token) return;
    setReviewError(null);
    if (reviewBody.trim().length < 10) {
      setReviewError('Say a little more — at least 10 characters.');
      return;
    }
    setReviewBusy(true);
    try {
      await endpoints.createReview(token, {
        bookingId: booking.id,
        rating,
        body: reviewBody.trim(),
      });
      setReviewed((current) => [...current, booking.id]);
      setReviewFor(null);
      setReviewBody('');
      setRating(5);
      setNotice('Review published. Thank you for helping the next renter.');
    } catch (caught) {
      setReviewError(errorMessage(caught));
    } finally {
      setReviewBusy(false);
    }
  };

  if (!ready) {
    return (
      <Screen title="Visit requests">
        <LoadingList layout="rows" label="Loading visit requests" rows={2} />
      </Screen>
    );
  }

  if (!user) {
    if (mobile) return <Screen title="Visit requests" testID="bookings-screen"><GuestPrompt page="/bookings" /></Screen>;
    return (
      <Screen title="Visit requests" testID="bookings-screen">
        <View style={{ gap: 6, paddingTop: space.xs }}>
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Every visit, in one place.
          </AppText>
          <AppText muted>Sign in to send a visit request and follow the owner’s decision.</AppText>
        </View>
        <Button
          label="Sign in to see visit requests"
          onPress={() => router.push(signInPath('/bookings') as never)}
        />
        <Button
          label="Create an account"
          variant="secondary"
          onPress={() => router.push('/auth/sign-up?next=%2Fbookings' as never)}
        />
        <Notice tone="info">
          A visit request is not a confirmed booking. The owner confirms the visit and the rent is
          captured when you send the request.
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen title={mobile ? 'Visit requests' : 'Visit requests'} testID="bookings-screen"
      onRefresh={reload} refreshing={loading && !!data}>
      {mobile ? (
        <Segmented label="Filter bookings" value={section} onChange={setSection} options={[
          { value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'past', label: 'History' },
        ]} />
      ) : <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Visit requests.
        </AppText>
        <AppText muted>
          Visit requests and their status. Rents show what was agreed when you sent each request.
        </AppText>
      </View>}
      {notice ? <Notice tone="info">{notice}</Notice> : null}
      {loading ? <LoadingList layout="rows" label="Loading visit requests" rows={2} /> : null}
      {!loading && error ? (
        <ErrorState title="Visit requests did not load" message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No visit requests yet"
          body="Open a PG, pick a room and send a visit request. You will see the owner’s reply here."
          actionLabel="Search PGs"
          onAction={() => router.push('/(tabs)/search')}
        />
      ) : null}

      {!loading && !error && items.length > 0 && !visible.length && (
        <EmptyState title={section === 'active' ? 'No active visits' : 'No past visits'}
          body="Switch to All to see your other visit requests." actionLabel="Show all" onAction={() => setSection('all')} />
      )}
      {!loading && !error && visible.length > 0
        ? visible.map((booking) => {
            const canCancel = booking.status === 'requested' || booking.status === 'accepted';
            const canReview =
              booking.status === 'completed' && !booking.hasReview && !reviewed.includes(booking.id);
            return (
              <Card key={booking.id} style={{ gap: space.sm, padding: space.md }}>
                <View style={{ flexDirection: mobile ? 'column-reverse' : 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: mobile ? undefined : 1, gap: 2 }}>
                    <AppText variant="subtitle" style={{ fontSize: 18 }}>
                      {booking.propertyTitle}
                    </AppText>
                    <AppText muted style={{ fontSize: 13.5 }}>
                      {booking.propertyArea} · {booking.roomTypeName}
                    </AppText>
                  </View>
                  {mobile ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Badge label={bookingLabel(booking.status)} tone={STATUS_TONE[booking.status]} />
                      <AppText variant="caption" muted>Requested {longDate(booking.createdAt)}</AppText>
                    </View>
                  ) : <Badge label={bookingLabel(booking.status)} tone={STATUS_TONE[booking.status]} />}
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: space.md,
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: radii.sm,
                    padding: space.sm,
                  }}
                >
                  <View style={{ gap: 2, flexGrow: mobile ? 1 : 0 }}>
                    <AppText variant="label">Rent at request</AppText>
                    <AppText bold>{inr(booking.rentAtSubmission)}/mo</AppText>
                  </View>
                  <View style={{ gap: 2, flexGrow: mobile ? 1 : 0 }}>
                    <AppText variant="label">Visit</AppText>
                    <AppText>{longDate(booking.visitAt)}</AppText>
                  </View>
                  {!mobile && <View style={{ gap: 2 }}>
                    <AppText variant="label">Requested</AppText>
                    <AppText>{longDate(booking.createdAt)}</AppText>
                  </View>}
                </View>

                {booking.ownerNote ? (
                  <Notice
                    tone={booking.status === 'declined' ? 'danger' : 'info'}
                    title="Note from the owner"
                  >
                    {booking.ownerNote}
                  </Notice>
                ) : null}
                {booking.message ? (
                  <AppText muted style={{ fontSize: 13.5 }}>
                    Your message: “{booking.message}”
                  </AppText>
                ) : null}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {booking.isLive !== false ? (
                    <Button
                      label="View PG"
                      variant="secondary"
                      size="small"
                      onPress={() => router.push(`/listing/${booking.propertyId}`)}
                    />
                  ) : (
                    <AppText muted variant="small">
                      Listing currently unavailable
                    </AppText>
                  )}
                  {!legacyWebApi && canCancel && booking.isLive !== false && (
                    <Button label={change?.id === booking.id ? 'Keep current date' : 'Change visit date'}
                      size="small" variant="secondary" disabled={!!busyId}
                      onPress={() => setChange(change?.id === booking.id ? null : { id: booking.id, day: '' })} />
                  )}
                  {canCancel && change?.id !== booking.id ? (
                    <ConfirmButton
                      confirmLabel="Confirm cancellation"
                      label={busyId === booking.id ? 'Cancelling…' : 'Cancel request'}
                      disabled={!!busyId}
                      variant="danger"
                      size="small"
                      loading={busyId === booking.id}
                      onPress={() => cancel(booking)}
                    />
                  ) : null}
                  {canCancel && change?.id === booking.id && booking.isLive !== false && (
                    <View style={{ width: '100%', gap: space.sm }}>
                      <AppText bold>Choose a new visit day</AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {visitOptions().filter(option => option.value !== booking.visitAt).map(option => (
                          <Chip key={option.value} label={option.label} selected={change.day === option.value}
                            onPress={() => { if (!busyId) setChange({ id: booking.id, day: option.value }); }} />
                        ))}
                      </View>
                      <AppText>This replaces the current request and releases any reserved bed. Your message goes to the owner again. The owner must confirm the new date.</AppText>
                      <Button label="Review visit terms" variant="secondary" size="small" onPress={() => router.push('/legal/terms')} />
                      <Button label="Accept terms and request new date" disabled={!change.day || !!busyId}
                        loading={busyId === booking.id} onPress={() => reschedule(booking.id)} />
                    </View>
                  )}
                  {canReview ? (
                    <Button
                      label="Write a review"
                      variant="secondary"
                      size="small"
                      onPress={() => {
                        setReviewFor(reviewFor === booking.id ? null : booking.id);
                        setReviewError(null);
                      }}
                    />
                  ) : null}
                  {booking.hasReview || reviewed.includes(booking.id) ? (
                    <Badge label="Review published" tone="success" />
                  ) : null}
                  {booking.status === 'accepted' ? (
                    <AppText muted style={{ fontSize: 13 }}>
                      Reviews open after the owner marks this visit completed.
                    </AppText>
                  ) : null}
                  {booking.status === 'requested' ? (
                    <AppText muted style={{ fontSize: 13 }}>
                      You can review this PG once the visit is accepted and marked completed.
                    </AppText>
                  ) : null}
                </View>

                {reviewFor === booking.id ? (
                  <View style={{ gap: space.sm, paddingTop: space.xs }}>
                    <AppText variant="label">Your rating</AppText>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <Button
                          key={value}
                          label={`${value}`}
                          size="small"
                          variant={rating === value ? 'primary' : 'secondary'}
                          onPress={() => setRating(value)}
                          accessibilityHint={`Rate ${value} out of 5`}
                        />
                      ))}
                    </View>
                    <Field
                      label="Your review"
                      hint="What should the next renter know? At least 10 characters."
                      value={reviewBody}
                      onChangeText={setReviewBody}
                      multiline
                      maxLength={800}
                      error={reviewError}
                    />
                    <Button
                      label={reviewBusy ? 'Publishing…' : 'Publish review'}
                      onPress={() => submitReview(booking)}
                      loading={reviewBusy}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })
        : null}

      {!mobile && <><View style={{ height: 8 }} /><SignOutButton variant="ghost" /></>}
    </Screen>
  );
}

export default function BookingsScreen() {
  return (
    <TabGate>
      <BookingsContent />
    </TabGate>
  );
}
