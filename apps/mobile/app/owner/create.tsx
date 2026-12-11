import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { AMENITIES, FOOD_POLICIES, GENDER_POLICIES, propertyInputSchema, roomTypeInputSchema } from '@findnearpg/shared';
import type { FoodPolicy, GenderPolicy } from '@findnearpg/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { endpoints, errorMessage } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { foodLabel, genderLabel } from '../../src/format';
import { space } from '../../src/theme';
import {
  AppText,
  Button,
  Card,
  Chip,
  Field,
  Notice,
  Screen,
  Segmented,
} from '../../src/ui';

type RoomDraft = {
  name: string;
  sharing: string;
  monthlyRent: string;
  deposit: string;
  totalBeds: string;
  availableBeds: string;
};

type PickedPhoto = { uri: string; name: string; type: string; size: number };

const blankRoom = (index: number): RoomDraft => ({
  name: index === 0 ? 'Single sharing' : 'Double sharing',
  sharing: index === 0 ? '1' : '2',
  monthlyRent: index === 0 ? '12000' : '8500',
  deposit: index === 0 ? '12000' : '8500',
  totalBeds: '4',
  availableBeds: '2',
});

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export default function CreateListingScreen() {
  const router = useRouter();
  const { user, token, ready } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [area, setArea] = useState('');
  const [gender, setGender] = useState<GenderPolicy>('coed');
  const [food, setFood] = useState<FoodPolicy>('both');
  const [amenities, setAmenities] = useState<string[]>(['WiFi', 'Meals']);
  const [rooms, setRooms] = useState<RoomDraft[]>([blankRoom(0)]);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; submitted: boolean; uploadFailures: number } | null>(null);

  const updateRoom = (index: number, patch: Partial<RoomDraft>) => {
    setRooms((current) => current.map((room, position) => (position === index ? { ...room, ...patch } : room)));
  };

  const pickPhotos = async () => {
    setPhotoError(null);
    try {
      const permission =
        process.env.EXPO_OS === 'web'
          ? { granted: true }
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhotoError('Photo access was denied. Allow photos in system settings to add images.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 6 - photos.length),
        quality: 0.8,
      });
      if (result.canceled) return;
      const next: PickedPhoto[] = [];
      for (const asset of result.assets) {
        const size = asset.fileSize ?? 0;
        if (size > MAX_PHOTO_BYTES) {
          setPhotoError('Each photo must be 5 MB or smaller. That one was not added.');
          continue;
        }
        next.push({
          uri: asset.uri,
          name: asset.fileName ?? `pg-photo-${Date.now()}.jpg`,
          type: asset.mimeType ?? 'image/jpeg',
          size,
        });
      }
      setPhotos((current) => [...current, ...next].slice(0, 6));
    } catch (caught) {
      setPhotoError(errorMessage(caught));
    }
  };

  const submit = async (submitForReview: boolean) => {
    if (!token) {
      router.push(signInPath('/owner/create') as never);
      return;
    }
    setFormError(null);
    setPhotoError(null);
    setErrors({});

    const parsed = propertyInputSchema.safeParse({
      title,
      description,
      address,
      city,
      area,
      genderPolicy: gender,
      foodPolicy: food,
      amenities,
    });
    const parsedRooms = rooms.map((room) =>
      roomTypeInputSchema.safeParse({
        name: room.name,
        sharing: room.sharing,
        monthlyRent: room.monthlyRent,
        deposit: room.deposit,
        totalBeds: room.totalBeds,
        availableBeds: room.availableBeds,
      }),
    );
    const fieldErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
    }
    parsedRooms.forEach((room, index) => {
      if (room.success) return;
      const issue = room.error.issues[0];
      if (issue) fieldErrors[`room-${index}`] = `${issue.path[0]}: ${issue.message}`;
    });
    if (photos.length === 0) fieldErrors.photos = 'Add at least one photo of the PG.';
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setFormError('Check the highlighted fields before continuing.');
      return;
    }

    setBusy(true);
    try {
      const property = await endpoints.createProperty(token, {
        ...parsed.data,
        rooms: parsedRooms.map((room) => (room.success ? room.data : null)).filter(Boolean),
      });
      let uploadFailures = 0;
      for (const photo of photos) {
        try {
          await endpoints.uploadPhoto(token, property.id, {
            uri: photo.uri,
            name: photo.name,
            type: photo.type,
          });
        } catch {
          uploadFailures += 1;
        }
      }
      let submitted = false;
      if (submitForReview) {
        try {
          await endpoints.submitProperty(token, property.id);
          submitted = true;
        } catch (caught) {
          setFormError(errorMessage(caught));
        }
      }
      setCreated({ id: property.id, submitted, uploadFailures });
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <Screen title="New listing" back>
        <AppText muted>Checking your session…</AppText>
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="New listing" back>
        <Notice tone="info">Sign in with an owner account to add a listing.</Notice>
        <Button label="Owner sign in" onPress={() => router.push(signInPath('/owner/create') as never)} />
      </Screen>
    );
  }

  if (user.role !== 'owner') {
    return (
      <Screen title="New listing" back>
        <Notice tone="warning">Only owner accounts can create listings.</Notice>
      </Screen>
    );
  }

  if (created) {
    return (
      <Screen title="New listing" back testID="listing-created-screen">
        <Notice tone="success" title={created.submitted ? 'Listing sent for review' : 'Draft saved'}>
          {created.submitted
            ? 'An admin reviews new listings before they appear in search. You can follow the status on your dashboard.'
            : 'Your listing is saved as a draft. Submit it for review from the owner dashboard when you are ready.'}
          {created.uploadFailures > 0
            ? ` ${created.uploadFailures} photo${
                created.uploadFailures === 1 ? '' : 's'
              } could not be uploaded. Open the listing from your dashboard to retry.`
            : ''}
        </Notice>
        <Button label="Back to dashboard" onPress={() => router.replace('/owner')} />
      </Screen>
    );
  }

  return (
    <Screen title="New listing" back testID="create-listing-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="eyebrow">New listing</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Add your PG details.
        </AppText>
        <AppText muted>
          Renters see photos, rent, sharing and meals. Every new listing goes to moderation before it
          appears in search.
        </AppText>
      </View>

      {formError ? <Notice tone="danger">{formError}</Notice> : null}

      <Card style={{ gap: space.md, padding: space.lg }}>
        <Field
          label="Listing title"
          placeholder="Sunny double sharing near Koramangala"
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          required
        />
        <Field
          label="Description"
          hint="At least 30 characters about the rooms, house rules and meals."
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={1200}
          error={errors.description}
          required
        />
        <Field
          label="Address"
          placeholder="14, 5th Cross, Koramangala 5th Block"
          value={address}
          onChangeText={setAddress}
          error={errors.address}
          required
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <View style={{ flexGrow: 1, minWidth: 180 }}>
            <Field label="City" value={city} onChangeText={setCity} error={errors.city} required />
          </View>
          <View style={{ flexGrow: 1, minWidth: 180 }}>
            <Field
              label="Locality"
              placeholder="Koramangala"
              value={area}
              onChangeText={setArea}
              error={errors.area}
              required
            />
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
      </Card>

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="title" style={{ flex: 1 }}>
            Photos
          </AppText>
          <AppText muted style={{ fontSize: 13 }}>
            {photos.length}/6
          </AppText>
        </View>
        <AppText muted style={{ fontSize: 13.5 }}>
          At least one photo is required. JPEG or PNG, up to 5 MB each. Use real photos of the rooms.
        </AppText>
        {photos.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((photo, index) => (
              <View key={`${photo.uri}-${index}`} style={{ width: 96, gap: 4 }}>
                <Image
                  source={{ uri: photo.uri }}
                  alt={`Selected photo ${index + 1}`}
                  contentFit="cover"
                  style={{ width: 96, height: 72, borderRadius: 8 }}
                />
                <Button
                  label="Remove"
                  variant="ghost"
                  size="small"
                  onPress={() => setPhotos((current) => current.filter((_, position) => position !== index))}
                />
              </View>
            ))}
          </View>
        ) : null}
        <Button
          label={photos.length >= 6 ? 'Photo limit reached' : 'Choose photos'}
          variant="secondary"
          disabled={photos.length >= 6}
          onPress={pickPhotos}
        />
        {errors.photos ? <AppText style={{ color: '#A33128', fontSize: 13 }}>{errors.photos}</AppText> : null}
        {photoError ? <Notice tone="warning">{photoError}</Notice> : null}
      </View>

      <View style={{ gap: space.sm }}>
        <AppText variant="title">Rooms and prices</AppText>
        <AppText muted style={{ fontSize: 13.5 }}>
          Rent is per bed, per month. Available beds must not be more than total beds.
        </AppText>
        {rooms.map((room, index) => (
          <Card key={index} style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppText bold style={{ flex: 1 }}>
                Room {index + 1}
              </AppText>
              {rooms.length > 1 ? (
                <Button
                  label="Remove"
                  variant="ghost"
                  size="small"
                  onPress={() => setRooms((current) => current.filter((_, position) => position !== index))}
                />
              ) : null}
            </View>
            <Field
              label="Sharing name"
              value={room.name}
              onChangeText={(value) => updateRoom(index, { name: value })}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <View style={{ flexGrow: 1, minWidth: 100 }}>
                <Field
                  label="People sharing"
                  value={room.sharing}
                  onChangeText={(value) => updateRoom(index, { sharing: value.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flexGrow: 1, minWidth: 120 }}>
                <Field
                  label="Monthly rent ₹"
                  value={room.monthlyRent}
                  onChangeText={(value) => updateRoom(index, { monthlyRent: value.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flexGrow: 1, minWidth: 120 }}>
                <Field
                  label="Deposit ₹"
                  value={room.deposit}
                  onChangeText={(value) => updateRoom(index, { deposit: value.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <View style={{ flexGrow: 1, minWidth: 120 }}>
                <Field
                  label="Total beds"
                  value={room.totalBeds}
                  onChangeText={(value) => updateRoom(index, { totalBeds: value.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flexGrow: 1, minWidth: 120 }}>
                <Field
                  label="Beds free now"
                  value={room.availableBeds}
                  onChangeText={(value) => updateRoom(index, { availableBeds: value.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            {errors[`room-${index}`] ? (
              <AppText style={{ color: '#A33128', fontSize: 13 }}>{errors[`room-${index}`]}</AppText>
            ) : null}
          </Card>
        ))}
        <Button
          label="Add another room"
          variant="secondary"
          disabled={rooms.length >= 10}
          onPress={() => setRooms((current) => [...current, blankRoom(current.length)])}
        />
      </View>

      <Pressable
        accessibilityRole="text"
        style={{ paddingVertical: space.xs }}
      >
        <AppText muted style={{ fontSize: 12.5 }}>
          By submitting you confirm these details are accurate for the PG you own or manage. Admin
          decisions and their reasons are kept in the moderation history.
        </AppText>
      </Pressable>

      <Button
        label={busy ? 'Saving…' : 'Save and submit for review'}
        onPress={() => submit(true)}
        loading={busy}
      />
      <Button
        label="Save as draft"
        variant="secondary"
        onPress={() => submit(false)}
        disabled={busy}
      />
    </Screen>
  );
}
