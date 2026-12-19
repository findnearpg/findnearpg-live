import { DEFAULT_FILTERS, useSearch } from '../../src/search-state';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { listingMetadata } from '@findnearpg/shared/src/portal-pages.mjs';
import { audience, nativeRole, portal } from '../../src/portal';
import { PhotoPager } from '../../src/renter/PhotoPager';
import { ApproximatePropertyMap } from '../../src/GoogleMapPreview';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check, Heart, Phone } from '../../src/icons';
import { endpoints, photoSource, photoRenditionUrl, errorMessage } from '../../src/api';
import { phoneHref } from '../../src/contact';
import { useAuth, signInPath } from '../../src/auth';
import { stashBookingDraft, takeBookingDraft } from '../../src/pending-action';
import {
  bookingLabel,
  dayMonth,
  foodLabel,
  genderLabel,
  inr,
  longDate,
  propertyLabel,
  ratingText,
  rent,
  visitOptions,
} from '../../src/format';
import { useLayoutWidth, useQuery, isUnauthorized } from '../../src/hooks';
import { colors, radii, space } from '../../src/theme';
import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  ErrorState,
  Field,
  Skeleton,
  Notice,
  Screen,
  SectionHeading,
} from '../../src/ui';

export default function ListingScreen() {
  const params = useLocalSearchParams<{ id: string; sharing?: string; maxRent?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { wide, desktop } = useLayoutWidth();
  const { user, token } = useAuth();
  const returnPath = `/listing/${id}`;

  const [saved, setSaved] = useState<boolean | 'checking' | 'failed'>('checking');
  const [shortlistRetry, setShortlistRetry] = useState(0);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [visit, setVisit] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [terms, setTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [booking, setBooking] = useState<{ id: string; status: string } | null>(null);
  const [restored, setRestored] = useState(false);
  const [refreshing, setRefreshing] = useState(0);

  const { data, loading, error, reload } = useQuery(
    (signal) => endpoints.listing(id, signal, token),
    [id, refreshing, token],
  );
  const listing = data?.listing;
  useEffect(() => {
    if (portal !== 'tenant' || !listing || listing.status !== 'approved' ||
        location.pathname !== '/listing/' + listing.id) return;
    const { title, description } = listingMetadata(listing);
    document.title = title;
    const url = location.origin + location.pathname;
    const publish = listing.isDemo === false && !location.search && document.documentElement.dataset.indexing === 'public';
    for (const [selector, value] of [
      ['name="description"', description], ['property="og:description"', description],
      ['property="og:title"', title], ['property="og:url"', url],
      ['name="robots"', publish ? 'index,follow' : 'noindex,nofollow'],
    ] as const) {
      document.querySelector('meta[' + selector + ']')?.setAttribute('content', value);
    }
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!publish) canonical?.remove();
    else {
      const link = canonical ?? document.createElement('link');
      link.rel = 'canonical';
      link.href = url;
      if (!canonical) document.head.append(link);
    }
  }, [listing]);
  const { library: { remember }, setFilters } = useSearch();
  const sharing = Number(params.sharing);
  const budget = Number(params.maxRent);
  useEffect(() => {
    if (listing?.id === id && listing.status === 'approved' && audience === 'tenant') {
      remember({ id, title: listing.title, area: listing.area });
    }
  }, [id, listing, remember]);

  useEffect(() => {
    setSaveNotice(null);
    if (!token || audience !== 'tenant') {
      setSaved(false);
      return;
    }
    const controller = new AbortController();
    setSaved('checking');
    endpoints
      .shortlist(token, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSaved(result.items.some((item) => item.id === id));
      })
      .catch(() => {
        if (!controller.signal.aborted) setSaved('failed');
      });
    return () => controller.abort();
  }, [id, token, shortlistRetry]);

  useEffect(() => {
    if (!listing) return;
    const firstOpen = listing.rooms.find(room => room.availableBeds > 0 &&
      (!sharing || room.sharing === sharing) && (!budget || room.monthlyRent <= budget));
    setSelectedRoom((current) =>
      current && listing.rooms.some((room) => room.id === current && room.availableBeds > 0)
        ? current
        : (firstOpen?.id ?? null),
    );
  }, [listing, sharing, budget]);

  const toggleSave = async () => {
    if (saveBusy || saved === 'checking') return;
    if (saved === 'failed') {
      setShortlistRetry(value => value + 1);
      return;
    }
    if (!user || !token) {
      router.push(signInPath(returnPath));
      return;
    }
    setSaveBusy(true);
    setSaveNotice(null);
    try {
      if (saved) {
        await endpoints.unsave(token, id);
        setSaved(false);
        setSaveNotice({ tone: 'success', message: 'Removed from your shortlist.' });
      } else {
        await endpoints.save(token, id);
        setSaved(true);
        setSaveNotice({ tone: 'success', message: 'Saved. Find it under Saved any time.' });
      }
    } catch (caught) {
      setSaved('failed');
      setSaveNotice({ tone: 'danger', message: errorMessage(caught) });
    } finally {
      setSaveBusy(false);
    }
  };

  const contact = async (channel: 'phone' | 'whatsapp', question?: string) => {
    if (listing?.owner?.verificationStatus !== 'approved' || audience !== 'tenant') return;
    const number =
      channel === 'whatsapp'
        ? listing.owner.whatsapp || listing.owner.contactPhone
        : listing.owner.contactPhone;
    const href = phoneHref(number);
    if (!href) {
      setContactError('The owner’s phone number is unavailable.');
      return;
    }
    setContactError(null);
    try {
      await Linking.openURL(
        channel === 'phone' ? href : 'https://wa.me/' + href.slice(5) +
          (question ? '?text=' + encodeURIComponent(question) : ''),
      );
    } catch {
      setContactError('Could not open the app. Contact the owner at ' + href.slice(4) + '.');
    }
  };

  const submitBooking = async () => {
    if (!user || !token) {
      router.push(signInPath(returnPath));
      return;
    }
    if (!selectedRoom) {
      setSubmitError('Choose a room to request a visit.');
      return;
    }
    if (!terms) {
      setSubmitError('Accept the visit terms to send a request.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await endpoints.createBooking(token, {
        propertyId: id,
        roomTypeId: selectedRoom,
        termsAccepted: true,
        message: message.trim() || undefined,
        visitAt: visit ?? undefined,
      });
      setBooking({ id: result.booking.id, status: result.booking.status });
      setMessage('');
      setTerms(false);
      setRefreshing((value) => value + 1);
    } catch (caught) {
      if (isUnauthorized(caught)) {
        stashBookingDraft({
          userId: user.id,
          propertyId: id,
          roomTypeId: selectedRoom,
          visitAt: visit ?? '',
          message: message.trim(),
          terms: true,
        });
        router.push(signInPath(returnPath, 'expired'));
        return;
      }
      setSubmitError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  // Coming back after signing in again: put the visit request back the way the
  // renter left it and say so.
  useEffect(() => {
    if (!user || !token) return;
    const draft = takeBookingDraft(id, user.id);
    if (!draft) return;
    setSelectedRoom(draft.roomTypeId);
    setVisit(draft.visitAt || null);
    setMessage(draft.message);
    setTerms(draft.terms);
    setSubmitError(null);
    setRestored(true);
  }, [id, user, token]);

  if (loading) {
    return (
      <Screen wide title="PG details" back>
        <View accessibilityRole="progressbar" accessibilityLabel="Loading PG details"
          style={{ flexDirection: desktop ? 'row' : 'column', gap: desktop ? 32 : 20 }}>
          <View style={{ flex: desktop ? 1.25 : undefined, gap: space.sm }}>
            <View style={{ width: '100%', aspectRatio: nativeRole === 'tenant' ? 1.55 : wide ? 16 / 9 : 4 / 3,
              backgroundColor: colors.surfaceAlt, borderRadius: radii.md }} />
            <Skeleton width="40%" height={48} />
            <Skeleton width="65%" height={14} />
          </View>
          <View style={{ flex: desktop ? 1 : undefined, gap: 18 }}>
            <Skeleton width="64%" height={26} />
            <Skeleton height={wide ? 86 : 68} />
            <Skeleton width="48%" height={20} />
            <Skeleton width="58%" height={36} />
            <Skeleton height={96} />
            <Skeleton height={160} />
            <Skeleton height={180} />
            <Skeleton height={160} />
          </View>
        </View>
      </Screen>
    );
  }

  if (error || !listing) {
    return (
      <Screen title="PG details" back>
        <ErrorState
          title="This PG could not be opened"
          message={error ?? 'The listing may have been archived. Search for other PGs nearby.'}
          onRetry={reload}
        />
      </Screen>
    );
  }

  const photos = listing.photos;
  const current = photos[Math.min(activePhoto, photos.length - 1)];
  const hasBeds = listing.availableBeds > 0;
  const owner = listing.owner;
  const ownerVerified = owner?.verificationStatus === 'approved';
  const ownerPreview = audience === 'owner';
  const callLink = portal === 'tenant' && owner && ownerVerified ? phoneHref(owner.contactPhone) : null;
  const renterApp = nativeRole === 'tenant';
  const selected = listing.rooms.find((room) => room.id === selectedRoom) ?? null;

  return (
    <Screen wide title="PG details" back testID="listing-screen">
      {portal === 'owner' && <div className="op-heading">
        <div><h1>Listing preview</h1><p className="op-sub">{propertyLabel(listing.status)} · Saved photos, room prices and property details</p></div>
        <button className="op-btn secondary" onClick={() => router.navigate('/owner?view=listings')}>My listings</button>
      </div>}
      <View style={{ flexDirection: desktop ? 'row' : 'column', gap: desktop ? 32 : 20 }}>
        <View style={{ flex: desktop ? 1.25 : undefined, gap: 18 }}>
          <View style={{ gap: space.sm }}>
            {current && renterApp ? <PhotoPager key={listing.id} listing={listing} token={token} /> : current ? (
              <Image
                source={photoSource(photoRenditionUrl(current.url, 960), token)}
                cachePolicy={listing.status === 'approved' ? 'disk' : 'none'}
                accessibilityLabel={current.alt || `Photo of ${listing.title}`}
                contentFit="cover"
                priority="high"
                style={{
                  width: '100%',
                  aspectRatio: wide ? 16 / 9 : 4 / 3,
                  borderRadius: radii.md,
                  backgroundColor: colors.surfaceAlt,
                }}
              />
            ) : (
              <View
                style={{
                  width: '100%',
                  aspectRatio: 16 / 9,
                  borderRadius: radii.md,
                  backgroundColor: colors.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText muted>No photos yet</AppText>
              </View>
            )}
            {!renterApp && photos.length > 1 ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {photos.map((photo, index) => (
                  <Pressable
                    key={photo.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Show photo ${index + 1} of ${photos.length}`}
                    aria-pressed={index === activePhoto}
                    accessibilityState={{ selected: index === activePhoto }}
                    onPress={() => setActivePhoto(index)}
                    style={{
                      width: 64,
                      height: 48,
                      borderRadius: radii.sm,
                      overflow: 'hidden',
                      borderWidth: index === activePhoto ? 2 : 1,
                      borderColor: index === activePhoto ? colors.accent : colors.border,
                    }}
                  >
                    <Image
                      source={photoSource(photoRenditionUrl(photo.url, 160), token)}
                      cachePolicy={listing.status === 'approved' ? 'disk' : 'none'}
                      accessibilityLabel=""
                      contentFit="cover"
                      style={{ width: '100%', height: '100%' }}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}
            <AppText muted style={{ fontSize: 12.5 }}>
              {listing.isDemo ? 'Demo listing with stock photos.' : 'Photos supplied by the owner.'}
            </AppText>
          </View>
        </View>
        <View style={{ flex: desktop ? 1 : undefined, gap: 18 }}>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={genderLabel(listing.genderPolicy)} tone="accent" />
              <Badge label={foodLabel(listing.foodPolicy)} />
              {listing.isDemo ? <Badge label="Demo listing" tone="warning" /> : null}
              {hasBeds ? (
                <Badge label={`${listing.availableBeds} beds free`} tone="success" />
              ) : (
                <Badge label="No beds free" tone="danger" />
              )}
            </View>
            <AppText
              variant="display"
              accessibilityRole="header"
              style={{ fontSize: renterApp ? 23 : wide ? 36 : 28, lineHeight: renterApp ? 29 : wide ? 43 : 34 }}
            >
              {listing.title}
            </AppText>
            <AppText muted>
              {listing.area}, {listing.city}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <AppText variant="title" style={{ fontSize: 24 }}>
                From {inr(listing.minRent)}
              </AppText>
              <AppText muted style={{ fontSize: 14 }}>
                per month, excluding deposit
              </AppText>
            </View>
            <AppText muted style={{ fontSize: 14 }}>
              {ratingText(listing.rating, listing.reviewCount)}
            </AppText>
          </View>

          {audience === 'tenant' && <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.sm }}>
            <Button
              icon={<Heart size={18} color={saved === true ? colors.accent : colors.white} />}
              label={saved === 'checking' ? 'Checking shortlist…' : saved === 'failed' ? 'Retry shortlist check'
                : saved ? 'Saved to shortlist' : 'Save this PG'}
              variant={saved === true ? 'secondary' : 'primary'}
              loading={saveBusy || saved === 'checking'}
              onPress={toggleSave}
            />
            {owner && ownerVerified ? (
              <Button
                label="Contact owner"
                icon={<Phone size={17} color={colors.text} />}
                variant="secondary"
                onPress={() => contact('phone')}
                accessibilityHint="Opens your phone app to call the verified owner"
              />
            ) : (
              <AppText muted variant="small">
                Contact available after owner verification
              </AppText>
            )}
          </View>}
          {saveNotice ? <Notice tone={saveNotice.tone}>{saveNotice.message}</Notice> : null}
          {contactError ? <Notice tone="danger">{contactError}</Notice> : null}
        </View>
      </View>
      <View style={{ flexDirection: desktop ? 'row' : 'column', gap: desktop ? 32 : 20 }}>
        <View style={{ flex: desktop ? 1.25 : undefined, gap: 20 }}>
          {!hasBeds ? (
            <Notice tone="warning" title="No beds free right now">
              {ownerPreview ? 'Update room availability in the listing editor when a bed opens up.' :
                'Every room in this PG is currently occupied. Shortlist it and we will show the next free bed when the owner updates availability.'}
            </Notice>
          ) : null}

          <Card style={{ gap: space.sm }}>
            <AppText variant="label">Address</AppText>
            <AppText>{listing.address}</AppText>
            <AppText muted style={{ fontSize: 13 }}>
              Exact contact details are shared with renters after the owner is verified.
            </AppText>
          </Card>

          {audience === 'tenant' ? <ApproximatePropertyMap cell={listing.cell} /> : null}

          <View style={{ gap: space.sm }}>
            <SectionHeading
              title="Rooms and sharing"
              description={ownerPreview ? 'Monthly rent, deposit and current availability per room type.' :
                'Pick the room you want to visit. Rent is captured when you send the request.'}
            />
            {listing.rooms.length === 0 ? (
              <Notice tone="warning">The owner is updating rooms and prices for this PG.</Notice>
            ) : (
              <View style={{ gap: 8 }}>
                {listing.rooms.map((room) => {
                  if (nativeRole === 'owner') return <Card key={room.id} style={{ gap: 6 }}>
                    <AppText>{room.name} · {rent(room.monthlyRent)}</AppText>
                    <AppText muted>{room.sharing}-sharing · Deposit {inr(room.deposit)}</AppText>
                    <AppText muted>{room.availableBeds} of {room.totalBeds} beds free</AppText>
                  </Card>;
                  if (ownerPreview) return <Card key={room.id} style={{ gap: 6 }}>
                    <div className="op-heading"><strong>{room.name}</strong><strong>{rent(room.monthlyRent)}</strong></div>
                    <p>{room.sharing}-sharing · Deposit {inr(room.deposit)} · {room.availableBeds} of {room.totalBeds} beds free</p>
                  </Card>;
                  const isSelected = room.id === selectedRoom;
                  const full = room.availableBeds <= 0;
                  return (
                    <Pressable
                      key={room.id}
                      accessibilityRole="radio"
                      aria-checked={isSelected}
                      accessibilityState={{ checked: isSelected, disabled: full }}
                      accessibilityLabel={`${room.name}, ${inr(room.monthlyRent)} a month, ${
                        full ? 'no beds free' : `${room.availableBeds} beds free`
                      }`}
                      disabled={full}
                      onPress={() => setSelectedRoom(room.id)}
                      style={({ pressed }) => ({
                        borderWidth: isSelected ? 2 : 1,
                        borderColor: isSelected ? colors.accent : colors.border,
                        backgroundColor: full ? colors.surfaceAlt : colors.surface,
                        borderRadius: radii.md,
                        padding: space.md,
                        opacity: pressed ? 0.9 : full ? 0.7 : 1,
                        gap: 4,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <AppText bold style={{ flex: 1 }}>
                          {room.name}
                        </AppText>
                        <AppText bold>{rent(room.monthlyRent)}</AppText>
                      </View>
                      <AppText muted style={{ fontSize: 13 }}>
                        {room.sharing}-sharing · Deposit {inr(room.deposit)} ·{' '}
                        {full ? 'No beds free' : `${room.availableBeds} of ${room.totalBeds} beds free`}
                      </AppText>
                      {isSelected ? (
                        <AppText bold style={{ fontSize: 12.5, color: colors.accentPressed }}>
                          Selected for your visit request
                        </AppText>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
          {audience === 'tenant' && ownerVerified && (
            <Card style={{ gap: 10 }}>
              <AppText variant="subtitle" accessibilityRole="header">Ask the owner</AppText>
              <AppText muted variant="small">Choose a question to review in WhatsApp before sending. Your phone number will be visible if you send it.</AppText>
              {['Is a bed available?', 'What is included in the rent?', 'When can I visit?'].map(question => (
                <Button key={question} label={question} variant="secondary" size="small"
                  onPress={() => contact('whatsapp', 'Hi, I found ' + listing.title + ' in ' + listing.area +
                    ' on FindNearPG. ' + (selected ? 'I am interested in ' + selected.name + '. ' : '') + question)} />
              ))}
              <AppText variant="caption" muted>Visit the PG and verify the room before paying a deposit.</AppText>
            </Card>
          )}
        </View>
        <View style={{ flex: desktop ? 1 : undefined, gap: 20 }}>
          {nativeRole === 'owner' ? (
            <Card>
              <AppText>Renter enquiries</AppText>
              <AppText muted>Renters can request a visit when your listing is live and a bed is available.</AppText>
              <Button label="View visit requests" onPress={() => router.navigate('/owner?view=visits')} />
            </Card>
          ) : ownerPreview ? (
            <section className="op-panel op-box">
              <h2>Renter enquiries</h2>
              <p>{listing.status === 'approved'
                ? 'Renters can request a visit when a bed is available. Check Visit requests to respond.'
                : 'Renters can request a visit once this listing is live and beds are available.'}</p>
              <div><button className="op-btn" onClick={() => router.navigate('/owner?view=visits')}>View visit requests</button></div>
            </section>
          ) : booking ? (
            <Notice
              tone="success"
              title="Visit request sent"
              action={
                <Button
                  label="View my bookings"
                  size="small"
                  onPress={() => router.push('/(tabs)/bookings')}
                />
              }
            >
              Your request is with the owner. Reference {booking.id.slice(0, 8).toUpperCase()} · status{' '}
              {bookingLabel(booking.status as never)}. You will see updates in Visit requests.
            </Notice>
          ) : listing.status !== 'approved' || (user && user.role !== 'tenant') ? (
            <Notice>Visit requests are available to renters on published listings.</Notice>
          ) : user ? (
            <Card style={{ gap: space.md, padding: space.lg }}>
              <View style={{ gap: 4 }}>
                <AppText variant="title">Request a visit</AppText>
                <AppText muted>
                  {selected
                    ? `${selected.name} · ${rent(selected.monthlyRent)} · ${selected.availableBeds} bed${
                        selected.availableBeds === 1 ? '' : 's'
                      } free`
                    : 'Choose a room above to continue.'}
                </AppText>
              </View>

              <View style={{ gap: 6 }}>
                <AppText variant="label">Preferred visit day</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {visitOptions().map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={visit === option.value}
                      onPress={() => setVisit(visit === option.value ? null : option.value)}
                    />
                  ))}
                  <Chip label="No preference" selected={visit === null} onPress={() => setVisit(null)} />
                </View>
              </View>

              <Field
                label="Message to the owner"
                hint="Optional. Mention your move-in date or questions."
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={400}
              />

              <Pressable
                accessibilityRole="checkbox"
                aria-checked={terms}
                accessibilityState={{ checked: terms }}
                accessibilityLabel="I accept the visit terms"
                onPress={() => setTerms(!terms)}
                style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 5,
                    borderWidth: 2,
                    borderColor: terms ? colors.accent : colors.borderStrong,
                    backgroundColor: terms ? colors.accent : colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}
                >
                  {terms ? <Check size={16} color={colors.white} /> : null}
                </View>
                <AppText style={{ flex: 1, fontSize: 14 }}>
                  A request is not a confirmed booking. The owner confirms the visit, and the rent shown
                  stays as captured when I send this request.
                </AppText>
              </Pressable>

              {restored ? (
                <Notice tone="success" title="Pick up where you left off">
                  You are signed in again. Your visit request is ready to send.
                </Notice>
              ) : null}
              {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

              <Button
                label="Send visit request"
                onPress={submitBooking}
                loading={submitting}
                disabled={!selected || selected.availableBeds <= 0}
              />
              {selected && selected.availableBeds <= 0 ? (
                <AppText muted style={{ fontSize: 13 }}>
                  This room has no free beds, so it cannot take a request today.
                </AppText>
              ) : null}
            </Card>
          ) : (
            <Card style={{ gap: space.sm, padding: space.lg }}>
              <AppText variant="title">Request a visit</AppText>
              <AppText muted>
                Sign in to send a booking request, keep your shortlist and follow the owner’s decision.
              </AppText>
              <Button
                label="Sign in to request a visit"
                onPress={() => router.push(signInPath(returnPath))}
              />
              <Button
                label="Create an account"
                variant="secondary"
                onPress={() => router.push(`/auth/sign-up?next=${encodeURIComponent(returnPath)}`)}
              />
            </Card>
          )}
        </View>
      </View>
      <View style={{ gap: space.sm }}>
        <SectionHeading title="About this PG" />
        <AppText>{listing.description}</AppText>
        {listing.amenities.length > 0 ? (
          <View style={{ gap: 6 }}>
            <AppText variant="label">Amenities</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {listing.amenities.map((amenity) => (
                <Badge key={amenity} label={amenity} />
              ))}
            </View>
          </View>
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading title="Owner" />
        {owner ? (
          <Card style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppText bold style={{ flex: 1 }}>
                {owner.businessName}
              </AppText>
              {ownerVerified ? (
                <Badge label="Verified owner" tone="success" />
              ) : (
                <Badge label="Verification in review" tone="warning" />
              )}
            </View>
            <AppText muted style={{ fontSize: 14 }}>
              {owner.area}, {owner.city}
              {owner.verifiedAt ? ` · Verified ${longDate(owner.verifiedAt)}` : ''}
            </AppText>
            {owner.bio ? <AppText>{owner.bio}</AppText> : null}
            {ownerPreview && ownerVerified ? (
              <AppText muted>Contact phone · {owner.contactPhone}</AppText>
            ) : ownerVerified && audience === 'tenant' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {callLink ? <a href={callLink} aria-label={'Call owner at ' + owner.contactPhone}
                  style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, color: colors.accentPressed }}>
                  {owner.contactPhone}
                </a> : <Button
                  label="Call owner"
                  variant="secondary"
                  size="small"
                  onPress={() => contact('phone')}
                />}
                <Button
                  label="WhatsApp"
                  variant="secondary"
                  size="small"
                  onPress={() => contact('whatsapp')}
                />
              </View>
            ) : !ownerVerified ? (
              <AppText muted style={{ fontSize: 13 }}>
                Contact details appear after our team verifies this owner.
              </AppText>
            ) : null}
          </Card>
        ) : (
          <Notice tone="warning">Owner details are not available for this listing.</Notice>
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Reviews"
          description={
            listing.reviewCount > 0
              ? `${listing.rating?.toFixed(1) ?? '—'} from ${listing.reviewCount} verified visits`
              : 'Reviews come only from renters whose visit was marked complete.'
          }
        />
        {listing.reviews.length === 0 ? (
          <Notice tone="info">{ownerPreview ? 'No renter reviews yet.' : 'No reviews yet. Be the first to visit and share your experience.'}</Notice>
        ) : (
          <View style={{ gap: 8 }}>
            {listing.reviews.map((review) => (
              <Card key={review.id} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <AppText bold style={{ flex: 1 }}>
                    {review.author}
                  </AppText>
                  <Badge label={`${review.rating}/5`} tone="accent" />
                </View>
                <AppText muted style={{ fontSize: 12.5 }}>
                  Reviewed · {dayMonth(review.createdAt)}
                </AppText>
                <AppText>{review.body}</AppText>
              </Card>
            ))}
          </View>
        )}
      </View>

      {ownerVerified || ownerPreview ? null : (
        <Notice tone="info">
          This owner is still being verified. You can shortlist and request a visit. Phone and WhatsApp
          unlock once verification is approved.
        </Notice>
      )}
      {audience === 'tenant' && (
        <Button label={'More PGs in ' + listing.area} variant="secondary" onPress={() => {
          setFilters({ ...DEFAULT_FILTERS, area: listing.area, city: listing.city, available: true });
          router.navigate('/search');
        }} />
      )}
    </Screen>
  );
}
