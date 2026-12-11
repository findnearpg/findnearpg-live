import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import type { ListingSummary } from '@findnearpg/shared';
import { Pressable, View } from 'react-native';
import { assetUrl } from './api';
import { foodLabel, genderLabel, ratingText, rent } from './format';
import { colors, fonts, radii, shadow, space } from './theme';
import { AppText, Badge, focusRing } from './ui';

export function ListingCard({
  listing,
  onPress,
  footer,
}: {
  listing: ListingSummary;
  onPress: () => void;
  footer?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const cover = listing.photos[0];
  const available = listing.availableBeds > 0;

  useEffect(() => setImageFailed(false), [cover?.url]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${listing.title}, ${listing.area}, ${listing.city}, from ${rent(listing.minRent)}, ${
        available ? `${listing.availableBeds} beds free` : 'no beds free'
      }`}
      accessibilityHint="Opens the PG details"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: colors.surface,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: colors.border,
          overflow: 'hidden',
          opacity: pressed ? 0.94 : 1,
          ...shadow.card,
        },
        focusRing(focused),
      ]}
    >
      <View style={{ position: 'relative' }}>
        {cover && !imageFailed ? (
          <Image
            source={{ uri: assetUrl(cover.url) }}
            alt={cover.alt || `Photo of ${listing.title}`}
            contentFit="cover"
            onError={() => setImageFailed(true)}
            style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.surfaceAlt }}
          />
        ) : (
          <View
            style={{
              width: '100%',
              aspectRatio: 16 / 9,
              backgroundColor: colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText muted>Photo coming soon</AppText>
          </View>
        )}
        <View
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            flexDirection: 'row',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <Badge label={genderLabel(listing.genderPolicy)} tone="accent" />
          {listing.isDemo ? <Badge label="Demo" tone="warning" /> : null}
        </View>
        <View
          style={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            backgroundColor: colors.surface,
            borderRadius: radii.sm,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <AppText bold style={{ fontSize: 15 }}>
            {rent(listing.minRent)}
          </AppText>
        </View>
      </View>

      <View style={{ padding: space.md, gap: 6 }}>
        <AppText variant="subtitle" numberOfLines={2} style={{ fontSize: 18, lineHeight: 23 }}>
          {listing.title}
        </AppText>
        <AppText muted style={{ fontSize: 14 }}>
          {listing.area}, {listing.city}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
          <Badge label={foodLabel(listing.foodPolicy)} />
          <Badge label={available ? `${listing.availableBeds} beds free` : 'Full right now'} tone={available ? 'success' : 'danger'} />
          <Badge label={ratingText(listing.rating, listing.reviewCount)} />
        </View>
        {listing.amenities.length > 0 ? (
          <AppText
            muted
            numberOfLines={1}
            style={{ fontSize: 13, fontFamily: fonts.text }}
          >
            {listing.amenities.slice(0, 4).join(' · ')}
          </AppText>
        ) : null}
        {footer ? <View style={{ marginTop: space.xs }}>{footer}</View> : null}
      </View>
    </Pressable>
  );
}
