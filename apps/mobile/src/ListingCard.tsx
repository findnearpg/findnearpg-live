import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import type { ListingSummary } from '@findnearpg/shared';
import { Platform, Pressable, View, StyleSheet } from 'react-native';
import { assetUrl, endpoints, errorMessage } from './api';
import { useAuth, signInPath } from './auth';
import { useQuery } from './hooks';
import { foodLabel, genderLabel, inr, rent } from './format';
import { colors, fonts, radii, shadow } from './theme';
import { AppText, focusRing, Notice } from './ui';
import { BedDouble, Heart, ImageOff, MapPin, Star, Utensils } from './icons';

export function ListingGrid({
  items,
  shortlist = false,
  onRemove,
}: {
  items: ListingSummary[];
  shortlist?: boolean;
  onRemove?: (id: string) => void;
}) {
  const { token } = useAuth();
  const router = useRouter();
  const [width, setWidth] = useState(0);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const saved = useQuery(
    async (signal) =>
      token && !shortlist ? (await endpoints.shortlist(token, signal)).items.map((item) => item.id) : [],
    [token, shortlist],
  );
  const toggle = async (id: string, isSaved: boolean) => {
    if (!token) {
      router.push(signInPath('/listing/' + id));
      return;
    }
    setBusy(id);
    setError('');
    try {
      if (isSaved) await endpoints.unsave(token, id);
      else await endpoints.save(token, id);
      setChanges((current) => ({ ...current, [id]: !isSaved }));
      if (isSaved) onRemove?.(id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const columns = width >= 1080 ? 4 : width >= 815 ? 3 : width >= 550 ? 2 : 1;
  const gap = 20;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 12 }}>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved.error && <Notice tone="warning">{saved.error}</Notice>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {items.map((item) => {
          const selected = changes[item.id] ?? (shortlist || !!saved.data?.includes(item.id));
          return (
            <View
              key={item.id}
              style={{
                width: columns === 1 ? '100%' : Math.floor((width - gap * (columns - 1)) / columns),
              }}
            >
              <ListingCard
                listing={item}
                selected={selected}
                disabled={!!busy || saved.loading}
                onOpen={() => router.push('/listing/' + item.id)}
                onSave={() => toggle(item.id, selected)}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

function ListingCard({
  listing,
  selected,
  disabled,
  onOpen,
  onSave,
}: {
  listing: ListingSummary;
  selected: boolean;
  disabled: boolean;
  onOpen: () => void;
  onSave: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  const cover = listing.photos[0];
  const beds = listing.availableBeds;
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          Platform.OS === 'web'
            ? undefined
            : `${listing.title}, ${listing.area}, ${listing.city}, from ${rent(listing.minRent)}, ${beds} beds free${listing.isDemo ? ', demo' : ''}`
        }
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={onOpen}
        style={({ pressed }) => [
          { flexGrow: 1, opacity: pressed ? 0.9 : 1, borderRadius: radii.md },
          focusRing(focused),
        ]}
      >
        <View style={styles.cover}>
          {cover && !failed ? (
            <Image
              source={{ uri: assetUrl(cover.url) }}
              accessibilityLabel={cover.alt || listing.title}
              contentFit="cover"
              onError={() => setFailed(true)}
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <ImageOff size={22} color={colors.muted} />
              <AppText variant="caption" muted>
                Photo unavailable
              </AppText>
            </View>
          )}
          <View style={styles.tag}>
            <AppText variant="caption" bold>
              {genderLabel(listing.genderPolicy)}
            </AppText>
          </View>
          {listing.isDemo && (
            <View style={styles.demo}>
              <AppText variant="caption" style={{ color: 'white', fontSize: 11 }}>
                Demo
              </AppText>
            </View>
          )}
        </View>
        <View style={{ padding: 15, gap: 8, flexGrow: 1 }}>
          <View style={styles.line}>
            <MapPin size={15} color={colors.muted} />
            <AppText variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
              {listing.area}, {listing.city}
            </AppText>
            {listing.rating !== null && (
              <>
                <Star size={15} fill="#EAA12A" color="#C78009" />
                <AppText variant="caption" bold>
                  {listing.rating.toFixed(1)}
                </AppText>
              </>
            )}
          </View>
          <AppText
            variant="subtitle"
            numberOfLines={2}
            style={{ fontFamily: fonts.strong, fontSize: 17, lineHeight: 23, minHeight: 46 }}
          >
            {listing.title}
          </AppText>
          <View style={[styles.line, { flexWrap: 'wrap', gap: 6 }]}>
            <BedDouble size={16} color={colors.muted} />
            <AppText muted variant="caption">
              {beds ? beds + (beds === 1 ? ' bed free' : ' beds free') : 'Full'}
            </AppText>
            <Utensils size={15} color={colors.muted} style={{ marginLeft: 6 }} />
            <AppText muted variant="caption">
              {foodLabel(listing.foodPolicy)}
            </AppText>
          </View>
          <View style={{ flex: 1 }} />
          <View
            style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }]}
          >
            <AppText variant="subtitle" style={{ fontSize: 20 }}>
              {inr(listing.minRent)}
            </AppText>
            <AppText muted variant="caption">
              / month
            </AppText>
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={(selected ? 'Remove from saved, ' : 'Save, ') + listing.title}
        aria-pressed={selected}
        disabled={disabled}
        onPress={onSave}
        style={styles.heart}
      >
        <Heart
          color={selected ? colors.accent : colors.text}
          fill={selected ? colors.accent : 'transparent'}
          size={19}
          strokeWidth={1.9}
        />
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.md,
    ...shadow.card,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cover: {
    aspectRatio: 1.55,
    width: '100%',
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderTopLeftRadius: 11,
    borderTopRightRadius: 11,
  },
  heart: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 44,
    height: 44,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'white',
    ...shadow.card,
  },
  tag: {
    position: 'absolute',
    top: 14,
    left: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.surface,
    borderRadius: 6,
  },
  demo: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    paddingHorizontal: 7,
    paddingVertical: 1,
    backgroundColor: 'rgba(20,20,20,.75)',
    borderRadius: 4,
  },
});
