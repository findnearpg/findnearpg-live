import type { SearchFilters } from './search-state';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import type { ListingSummary } from '@findnearpg/shared';
import { Platform, Pressable, ScrollView, View, StyleSheet, useWindowDimensions } from 'react-native';
import { nativeRole } from './portal';
import { assetUrl, endpoints, errorMessage, photoRenditionUrl } from './api';
import { useAuth, signInPath } from './auth';
import { useQuery } from './hooks';
import { foodLabel, genderLabel, inr, rent } from './format';
import { colors, fonts, layout, radii, shadow } from './theme';
import { AppText, focusRing, Notice } from './ui';
import { BedDouble, Heart, ImageOff, MapPin, Star, Utensils } from './icons';

export function ListingGrid({
  items,
  carousel = false,
  match,
  largePhotos,
  shortlist = false,
  onRemove,
}: {
  items: ListingSummary[];
  carousel?: boolean;
  match?: Pick<SearchFilters, 'sharing' | 'maxRent'>;
  largePhotos?: boolean;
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
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const mobile = nativeRole === 'tenant';
  useFocusEffect(useCallback(() => {
    if (mobile) setChanges({});
  }, [mobile]));
  const gap = mobile ? 12 : 20;
  const initialWidth = mobile ? windowWidth - 32 : Math.min(windowWidth, layout.maxWidth) - 2 * layout.gutter;
  const available = width || Math.max(0, initialWidth);
  const horizontal = !mobile && !carousel && !!match && items.length === 1 && available >= 700;
  const columns = horizontal ? 1 : mobile ? Math.max(1, Math.floor(available / (320 * Math.max(1, fontScale))))
    : available >= 1080 ? 4 : available >= 815 ? 3 : available >= 550 ? 2 : 1;
  const tileWidth = carousel
    ? Math.min(370, available - (items.length > 1 ? 29 : 0))
    : Math.floor((available - gap * (columns - 1)) / columns);
  const cards = items.map((item, index) => {
    const selected = changes[item.id] ?? (shortlist || !!saved.data?.includes(item.id));
    const props = {
      listing: item, selected, disabled: !!busy || saved.loading, priority: index === 0,
      onOpen: () => {
        const room = new URLSearchParams();
        if (match?.sharing) room.set('sharing', String(match.sharing));
        if (match?.maxRent) room.set('maxRent', String(match.maxRent));
        const query = room.toString();
        router.push('/listing/' + item.id + (query ? '?' + query : ''));
      },
      onSave: () => toggle(item.id, selected),
    };
    return (
      <View key={item.id} style={{ width: !carousel && columns === 1 ? '100%' : tileWidth }}>
        {mobile ? <MobileListing {...props} featured={carousel || (largePhotos ?? (items.length === 1 && columns === 1)) || fontScale > 1.28 || tileWidth < 286} />
          : <ListingCard {...props} horizontal={horizontal} />}
      </View>
    );
  });
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 12 }}>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved.error && <Notice tone="warning">{saved.error}</Notice>}
      {carousel ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
          snapToInterval={tileWidth + gap} disableIntervalMomentum
          contentContainerStyle={{ gap, paddingBottom: 4 }}>
          {cards}
        </ScrollView>
      ) : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{cards}</View>}
    </View>
  );
}

type ListingProps = {
  listing: ListingSummary;
  selected: boolean;
  disabled: boolean;
  priority: boolean;
  onOpen: () => void;
  onSave: () => void;
};

function MobileListing({ listing, selected, disabled, onOpen, onSave, featured, priority }: ListingProps & { featured: boolean }) {
  const [failed, setFailed] = useState(false);
  const cover = listing.photos[0];
  const beds = listing.availableBeds;
  const vacancy = beds ? beds + (beds === 1 ? ' bed free' : ' beds free') : 'Full';
  const gender = genderLabel(listing.genderPolicy);
  const meals = foodLabel(listing.foodPolicy);
  return (
    <View style={styles.mobileCard}>
      <Pressable accessibilityRole="button" onPress={onOpen}
        accessibilityLabel={`${listing.title}, ${listing.area}, ${listing.city}, ${gender}, ${meals}, from ${rent(listing.minRent)}, ${vacancy}${listing.isDemo ? ', demo' : ''}`}
        style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }, !featured && styles.compact]}>
        <View style={[styles.photo, featured ? styles.panorama : styles.thumb]}>
          {cover && !failed ? <Image source={{ uri: assetUrl(photoRenditionUrl(cover.url, featured ? 960 : 320)) }} contentFit="cover"
            priority={priority ? 'high' : 'normal'}
            accessibilityLabel={cover.alt || listing.title} style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />
            : <ImageOff size={24} color={colors.muted} accessibilityLabel="Photo unavailable" />}
          {featured && <View style={styles.tag}><AppText variant="caption" bold>{gender}</AppText></View>}
          {listing.isDemo && <View style={styles.demo}><AppText style={{ color: colors.white, fontSize: 11, lineHeight: 18 }}>Demo</AppText></View>}
        </View>
        <View style={[styles.description, !featured && { flex: 1, padding: 0, paddingVertical: 3 }]}>
          <View style={[styles.line, { flexWrap: 'wrap' }]}>
            <AppText variant="subtitle" style={{ fontSize: featured ? 20 : 17 }}>{inr(listing.minRent)}</AppText>
            <AppText variant="caption" muted>/mo</AppText>
            {listing.rating !== null && <View style={[styles.line, { marginLeft: 'auto' }]}>
              <Star size={14} fill="#EAA12A" color="#C78009" />
              <AppText variant="caption" bold>{listing.rating.toFixed(1)}</AppText>
            </View>}
          </View>
          <AppText bold variant={featured ? 'body' : 'small'} numberOfLines={2}>{listing.title}</AppText>
          <View style={styles.line}>
            <MapPin size={14} color={colors.muted} />
            <AppText muted variant="caption" style={{ flex: 1 }} numberOfLines={1}>{listing.area}, {listing.city}</AppText>
          </View>
          <View style={[styles.line, { flexWrap: 'wrap', columnGap: 7 }]}>
            <AppText variant="caption" bold style={{ color: beds ? colors.success : colors.warning }}>{vacancy}</AppText>
            <AppText variant="caption" muted>{featured ? meals : gender + ' · ' + meals}</AppText>
          </View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }}
        accessibilityLabel={(selected ? 'Remove from saved, ' : 'Save, ') + listing.title}
        onPress={onSave} disabled={disabled}
        style={[styles.save, featured ? { right: 5, top: 5 } : { left: 10, top: 10 }]}>
        <View style={styles.saveCircle}>
          <Heart color={selected ? colors.accent : colors.heading} fill={selected ? colors.accent : 'transparent'} size={18} />
        </View>
      </Pressable>
    </View>
  );
}

function ListingCard({ listing, selected, disabled, onOpen, onSave, horizontal, priority }: ListingProps & { horizontal: boolean }) {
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
          horizontal && { flexDirection: 'row' },
          { flexGrow: 1, opacity: pressed ? 0.9 : 1, borderRadius: radii.lg },
          focusRing(focused),
        ]}
      >
        <View style={[styles.cover, horizontal && { width: '36%', borderTopRightRadius: 0, borderBottomLeftRadius: radii.lg - 1 }]}>
          {cover && !failed ? (
            <Image
              source={{ uri: assetUrl(photoRenditionUrl(cover.url, horizontal ? 960 : 640)) }}
              accessibilityLabel={cover.alt || listing.title}
              contentFit="cover"
              priority={priority ? 'high' : 'normal'}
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
        <View style={{ padding: horizontal ? 24 : 15, gap: 8, flexGrow: 1, flexShrink: 1, justifyContent: horizontal ? 'center' : 'flex-start' }}>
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
            style={{ fontFamily: fonts.strong, fontSize: 17, lineHeight: 23 }}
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
  mobileCard: {
    backgroundColor: colors.surface, borderRadius: radii.lg, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.border,
  },
  compact: { flexDirection: 'row', gap: 12, padding: 9 },
  photo: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  panorama: { width: '100%', aspectRatio: 1.75 },
  thumb: { width: '34%', minHeight: 126, borderRadius: radii.md },
  description: { gap: 5, padding: 13 },
  save: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  saveCircle: { backgroundColor: colors.surface, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  card: {
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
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
    borderTopLeftRadius: radii.lg - 1,
    borderTopRightRadius: radii.lg - 1,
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
