import { PropertyPin, parsePin, pinText } from '../../../src/PropertyPin';
import { resolvePropertyAddress } from '../../../src/property-address';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  AMENITIES,
  FOOD_POLICIES,
  GENDER_POLICIES,
  propertyInputSchema,
  roomTypeInputSchema,
} from '@findnearpg/shared';
import type { FoodPolicy, GenderPolicy, ListingDetail, PropertyStatus } from '@findnearpg/shared';
import { workspace } from '../../../src/portal';
import { Choices, Status } from '../../../src/owner/OwnerDesk';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ArrowLeft, ArrowRight } from '../../../src/icons';
import { photoSource, endpoints, errorMessage } from '../../../src/api';
import { useAuth, signInPath } from '../../../src/auth';
import { foodLabel, genderLabel, ownerLabel, propertyLabel } from '../../../src/format';
import { useQuery } from '../../../src/hooks';
import { colors, radii, space } from '../../../src/theme';
import {
  AppText,
  Badge,
  Button,
  ConfirmButton,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  LoadingList,
  Notice,
  Screen,
  SectionHeading,
  Segmented,
} from '../../../src/ui';

import { RoomFields, roomError, blankRoom, type RoomDraft } from '../../../src/RoomFields';

const STATUS_TONE: Record<PropertyStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  draft: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  archived: 'neutral',
};

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function EditListingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { user, token, ready } = useAuth();

  const { data, loading, error, reload } = useQuery<{ listing: ListingDetail | null }>(
    (signal) => {
      if (!token || !id) return Promise.resolve({ listing: null });
      return endpoints.ownerProperty(token, id, signal);
    },
    [token, id, ready],
  );
  const listing = data?.listing ?? null;

  const [tab, setTab] = useState('rooms');
  const previous = useRef<ListingDetail | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pin, setPin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [gender, setGender] = useState<GenderPolicy>('coed');
  const [food, setFood] = useState<FoodPolicy>('both');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [roomDrafts, setRoomDrafts] = useState<Record<string, RoomDraft>>({});
  const [newRoom, setNewRoom] = useState<RoomDraft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!listing) return;
    const last = previous.current;
    previous.current = listing;
    // A room or photo save refreshes the whole listing. Keep other in-progress edits.
    const fresh = !workspace || last?.id !== listing.id;
    setTitle(current => fresh || current === last?.title ? listing.title : current);
    setDescription(current => fresh || current === last?.description ? listing.description : current);
    setPin(current => fresh || current === pinText(last?.pin) ? pinText(listing.pin) : current);
    setAddress(current => fresh || current === last?.address ? listing.address : current);
    setCity(current => fresh || current === last?.city ? listing.city : current);
    setArea(current => fresh || current === last?.area ? listing.area : current);
    setGender(current => fresh || current === last?.genderPolicy ? listing.genderPolicy : current);
    setFood(current => fresh || current === last?.foodPolicy ? listing.foodPolicy : current);
    setAmenities(current => fresh || current === last?.amenities ? listing.amenities : current);
    const drafts: Record<string, RoomDraft> = {};
    for (const room of listing.rooms) {
      drafts[room.id] = {
        name: room.name,
        sharing: String(room.sharing),
        monthlyRent: String(room.monthlyRent),
        deposit: String(room.deposit),
        totalBeds: String(room.totalBeds),
        availableBeds: String(room.availableBeds),
      };
    }
    setRoomDrafts(current => {
      if (fresh) return drafts;
      const next = { ...drafts };
      for (const room of last?.rooms ?? []) {
        const draft = current[room.id];
        if (draft && next[room.id] && (Object.keys(draft) as (keyof RoomDraft)[]).some(key => draft[key] !== String(room[key]))) {
          next[room.id] = draft;
        }
      }
      return next;
    });
  }, [listing]);

  useEffect(() => {
    if (workspace && notice && !loading) {
      document.querySelector('[data-testid="edit-listing-screen"] [role="alert"]')?.scrollIntoView({ block: 'center' });
    }
  }, [notice, loading]);

  const saveDetails = async () => {
    if (!token) return;
    setNotice(null);
    const parsed = propertyInputSchema.safeParse({
      title,
      description,
      address,
      pin: parsePin(pin),
      city,
      area,
      genderPolicy: gender,
      foodPolicy: food,
      amenities,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      setNotice({ tone: 'danger', text: 'Check the highlighted fields before saving.' });
      return;
    }
    setErrors({});
    setBusy('details');
    try {
      await endpoints.updateProperty(token, id, parsed.data);
      setNotice({
        tone: 'success',
        text: 'Details saved. Edited content is back in moderation before renters see it.',
      });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const saveRoom = async (roomId: string) => {
    const draft = roomDrafts[roomId];
    if (!token || !draft) return;
    const parsed = roomTypeInputSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors((current) => ({
        ...current,
        [roomId]: parsed.error.issues[0] ? roomError(parsed.error.issues[0]) : 'Check this room',
      }));
      return;
    }
    setErrors((current) => ({ ...current, [roomId]: '' }));
    setBusy(roomId);
    setNotice(null);
    try {
      await endpoints.updateRoom(token, roomId, parsed.data);
      setNotice({ tone: 'success', text: `${parsed.data.name} updated.` });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const removeRoom = async (roomId: string) => {
    if (!token) return;
    setBusy(roomId);
    setNotice(null);
    try {
      await endpoints.deleteRoom(token, roomId);
      setNotice({ tone: 'success', text: 'Room removed from this listing.' });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const addRoom = async () => {
    if (!token || !newRoom) return;
    const parsed = roomTypeInputSchema.safeParse(newRoom);
    if (!parsed.success) {
      setErrors((current) => ({
        ...current,
        newRoom: parsed.error.issues[0] ? roomError(parsed.error.issues[0]) : 'Check the room details',
      }));
      return;
    }
    setBusy('newRoom');
    try {
      await endpoints.addRoom(token, id, parsed.data);
      setNewRoom(null);
      setNotice({ tone: 'success', text: 'Room added. Set availability before taking requests.' });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const movePhoto = async (index: number, direction: -1 | 1) => {
    if (!token || !listing) return;
    const next = [...listing.photos];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [photo] = next.splice(index, 1);
    if (!photo) return;
    next.splice(target, 0, photo);
    setBusy('photos');
    setNotice(null);
    try {
      await endpoints.reorderPhotos(
        token,
        id,
        next.map((item) => item.id),
      );
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const removePhoto = async (photoId: string) => {
    if (!token) return;
    setBusy(photoId);
    setNotice(null);
    try {
      await endpoints.deletePhoto(token, photoId);
      setNotice({ tone: 'info', text: 'Photo removed.' });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const addPhoto = async () => {
    if (!token) return;
    setBusy('upload');
    setNotice(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      if ((asset.fileSize ?? 0) === 0) {
        setNotice({ tone: 'danger', text: 'That file is empty. Pick another photo.' });
        return;
      }
      if ((asset.fileSize ?? 0) > MAX_PHOTO_BYTES) {
        setNotice({
          tone: 'danger',
          text: 'Photos must be 5 MB or smaller. Crop or compress it and try again.',
        });
        return;
      }
      if (asset.mimeType && !ALLOWED_PHOTO_TYPES.includes(asset.mimeType)) {
        setNotice({
          tone: 'danger',
          text: 'Photos must be JPEG, PNG or WebP. Export this one as JPEG and try again.',
        });
        return;
      }
      await endpoints.uploadPhoto(token, id, {
        uri: asset.uri,
        name: asset.fileName ?? `pg-photo-${Date.now()}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
      });
      setNotice({ tone: 'success', text: 'Photo added at the end of the gallery.' });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const submitForReview = async () => {
    if (!token) return;
    setBusy('submit');
    setNotice(null);
    try {
      await endpoints.submitProperty(token, id);
      setNotice({
        tone: 'success',
        text: 'Listing sent for review. It appears in search once approved.',
      });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const archive = async () => {
    if (!token) return;
    setBusy('archive');
    setNotice(null);
    try {
      await endpoints.archiveProperty(token, id);
      setNotice({ tone: 'info', text: 'Listing archived and removed from search.' });
      reload();
    } catch (caught) {
      setNotice({ tone: 'danger', text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  if (!ready) {
    return (
      <Screen title="Edit listing" back>
        <LoadingList layout="form" label="Loading listing editor" rows={1} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Edit listing" back>
        <Notice tone="info">Sign in with an owner account to edit this listing.</Notice>
        <Button
          label="Owner sign in"
          onPress={() => router.push(signInPath(`/owner/listing/${id}`) as never)}
        />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen title="Edit listing" back>
        <LoadingList layout="form" label="Loading listing editor" rows={2} />
      </Screen>
    );
  }

  if (error || !listing) {
    return (
      <Screen title="Edit listing" back>
        <ErrorState
          title="This listing could not be opened"
          message={error ?? 'It may belong to another owner or have been removed.'}
          onRetry={reload}
        />
      </Screen>
    );
  }

  const canSubmit = listing.status === 'draft' || listing.status === 'rejected';

  return (
    <Screen title="Edit listing" back testID="edit-listing-screen">
      {workspace ? <div>
        <h1>{listing.title}</h1>
        <div className="op-sub">
          <Status tone={listing.status} label={propertyLabel(listing.status)} />
          {listing.area}, {listing.city} · {listing.rooms.reduce((sum, room) => sum + room.availableBeds, 0)} beds free
        </div>
      </div> : <View style={{ gap: 6, paddingTop: space.xs }}>
        <AppText variant="eyebrow">Owner listing</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 36 }}>
          {listing.title}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Badge label={propertyLabel(listing.status)} tone={STATUS_TONE[listing.status]} />
          <Badge
            label={ownerLabel(listing.owner?.verificationStatus ?? 'pending')}
            tone={listing.owner?.verificationStatus === 'approved' ? 'success' : 'warning'}
          />
          <Badge label={`${listing.photos.length} photos`} />
        </View>
      </View>}

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {listing.moderationNote ? (
        <Notice tone={listing.status === 'rejected' ? 'danger' : 'info'} title="Admin note">
          {listing.moderationNote}
        </Notice>
      ) : null}
      {listing.status === 'approved' && (!workspace || tab !== 'rooms') ? (
        <Notice tone="info">
          Live in search. Saving content changes puts it back in moderation until an admin approves the
          edit.
        </Notice>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {canSubmit ? (
          <Button
            label={busy === 'submit' ? 'Sending…' : 'Submit for review'}
            size="small"
            loading={busy === 'submit'}
            onPress={submitForReview}
          />
        ) : null}
        {workspace ?
          <a className="op-btn secondary op-preview" href={'/listing/' + id} target="_blank" rel="noopener noreferrer">Preview saved listing ↗</a> :
          <Button label="Back to dashboard" variant="secondary" size="small" onPress={() => router.replace('/owner')} />}
        {listing.status === 'approved' || listing.status === 'pending' ? (
          <ConfirmButton
            confirmLabel="Confirm archive"
            label={busy === 'archive' ? 'Archiving…' : 'Archive listing'}
            variant="danger"
            size="small"
            loading={busy === 'archive'}
            onPress={archive}
          />
        ) : null}
      </View>

      {workspace && <Choices label="Edit listing sections" value={tab}
        onChange={next => { setTab(next); setNotice(null); }}
        options={[['rooms', 'Rooms and availability'], ['photos', 'Photos (' + listing.photos.length + ')'], ['details', 'Property details']]} />}
      {(!workspace || tab === 'photos') && <View nativeID={workspace ? 'listing-photos' : undefined} style={{ gap: space.sm }}>
        <SectionHeading
          title="Photos"
          description="The first photo is the cover. Order the photos renters see first."
        />
        {listing.photos.length === 0 ? (
          <EmptyState title="No photos yet" body="Add at least one photo before submitting." />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {listing.photos.map((photo, index) => (
              <Card key={photo.id} style={{ width: workspace ? 218 : 160, maxWidth: '100%', gap: 6, padding: 8 }}>
                <Image
                  source={photoSource(photo.url, token)}
                  cachePolicy="none"
                  accessibilityLabel={photo.alt || `Photo ${index + 1} of ${listing.title}`}
                  contentFit="cover"
                  style={{
                    width: '100%',
                    height: workspace ? 142 : 96,
                    borderRadius: radii.sm,
                    backgroundColor: colors.surfaceAlt,
                  }}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Badge
                    label={photo.isCover ? 'Cover' : `#${index + 1}`}
                    tone={photo.isCover ? 'accent' : 'neutral'}
                  />
                  <View style={{ flex: 1 }} />
                  <Button
                    label="Move photo earlier"
                    iconOnly
                    icon={<ArrowLeft size={18} />}
                    size="small"
                    variant="ghost"
                    disabled={index === 0 || busy === 'photos'}
                    onPress={() => movePhoto(index, -1)}
                    accessibilityHint="Move this photo earlier"
                  />
                  <Button
                    label="Move photo later"
                    iconOnly
                    icon={<ArrowRight size={18} />}
                    size="small"
                    variant="ghost"
                    disabled={index === listing.photos.length - 1 || busy === 'photos'}
                    onPress={() => movePhoto(index, 1)}
                    accessibilityHint="Move this photo later"
                  />
                </View>
                <ConfirmButton
                  confirmLabel="Confirm removal"
                  label="Remove"
                  size="small"
                  variant="danger"
                  loading={busy === photo.id}
                  onPress={() => removePhoto(photo.id)}
                />
              </Card>
            ))}
          </View>
        )}
        <Button
          label={busy === 'upload' ? 'Uploading…' : 'Add photo'}
          variant="secondary"
          loading={busy === 'upload'}
          onPress={addPhoto}
        />
      </View>}

      {(!workspace || tab === 'rooms') && <View style={{ gap: space.sm }}>
        {workspace ? <p>Set monthly rent per bed and save each room separately. Free beds cannot exceed total beds.</p> :
          <SectionHeading title="Rooms and sharing prices" />}
        {listing.rooms.length === 0 ? (
          <Notice tone="warning">Add a room before submitting this listing.</Notice>
        ) : null}
        {listing.rooms.map((room) => {
          const draft = roomDrafts[room.id];
          if (!draft) return null;
          return (
            <Card key={room.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppText bold style={{ flex: 1 }}>
                  {room.name}
                </AppText>
                <Badge
                  label={`${room.availableBeds}/${room.totalBeds} free`}
                  tone={room.availableBeds > 0 ? 'success' : 'danger'}
                />
              </View>
              <RoomFields
                room={draft}
                change={(next) => setRoomDrafts((prev) => ({ ...prev, [room.id]: next }))}
              />
              {errors[room.id] ? (
                <AppText style={{ color: colors.danger, fontSize: 13 }}>{errors[room.id]}</AppText>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button
                  label={busy === room.id ? 'Saving…' : 'Save room'}
                  size="small"
                  loading={busy === room.id}
                  onPress={() => saveRoom(room.id)}
                />
                {listing.rooms.length > 1 ? (
                  <ConfirmButton
                    confirmLabel="Confirm removal"
                    label="Remove room"
                    size="small"
                    variant="danger"
                    onPress={() => removeRoom(room.id)}
                  />
                ) : null}
              </View>
            </Card>
          );
        })}
        {newRoom ? (
          <Card style={{ gap: space.sm }}>
            <AppText bold>New room</AppText>
            <RoomFields room={newRoom} change={setNewRoom} />
            {errors.newRoom ? (
              <AppText style={{ color: colors.danger, fontSize: 13 }}>{errors.newRoom}</AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Add room" size="small" loading={busy === 'newRoom'} onPress={addRoom} />
              <Button label="Cancel" size="small" variant="ghost" onPress={() => setNewRoom(null)} />
            </View>
          </Card>
        ) : (
          <Button
            label="Add another room"
            variant="secondary"
            onPress={() => setNewRoom(blankRoom(1))}
          />
        )}
      </View>}

      {(!workspace || tab === 'details') && <View nativeID={workspace ? 'listing-details' : undefined} style={{ gap: space.md }}>
        <SectionHeading
          title="Listing details"
          description="Edited content returns to moderation before renters see it."
        />
        <Field label="Title" value={title} onChangeText={setTitle} error={errors.title} required />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          error={errors.description}
          required
        />
        <Field
          label="Address"
          value={address}
          onChangeText={setAddress}
          error={errors.address}
          required
        />
        <PropertyPin value={pin} change={setPin} error={errors.pin} onLocation={async (coords, signal) => {
          const suggestion = await resolvePropertyAddress(coords, signal);
          if (signal.aborted) return;
          if (suggestion.address) setAddress(suggestion.address);
          if (suggestion.city) setCity(suggestion.city);
          if (suggestion.area) setArea(suggestion.area);
        }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <View style={{ flexGrow: 1, minWidth: 180 }}>
            <Field label="City" value={city} onChangeText={setCity} error={errors.city} required />
          </View>
          <View style={{ flexGrow: 1, minWidth: 180 }}>
            <Field label="Locality" value={area} onChangeText={setArea} error={errors.area} required />
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="label">Who is it for</AppText>
          <Segmented
            label="Gender policy"
            options={GENDER_POLICIES.map((option) => ({ label: genderLabel(option), value: option }))}
            value={gender}
            onChange={setGender}
          />
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="label">Meals</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FOOD_POLICIES.map((option) => (
              <Chip
                key={option}
                label={foodLabel(option)}
                selected={food === option}
                onPress={() => setFood(option)}
              />
            ))}
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="label">Amenities</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {AMENITIES.map((amenity) => (
              <Chip
                key={amenity}
                label={amenity}
                selected={amenities.includes(amenity)}
                onPress={() =>
                  setAmenities((current) =>
                    current.includes(amenity)
                      ? current.filter((item) => item !== amenity)
                      : [...current, amenity],
                  )
                }
              />
            ))}
          </View>
        </View>
        <Button
          label={busy === 'details' ? 'Saving…' : 'Save details'}
          loading={busy === 'details'}
          onPress={saveDetails}
        />
      </View>}

      {(!workspace || tab === 'rooms') && <AppText muted style={{ fontSize: 12.5 }}>
        Availability changes do not overwrite accepted requests.
      </AppText>}
      <View style={{ height: space.sm }} />
    </Screen>
  );
}
