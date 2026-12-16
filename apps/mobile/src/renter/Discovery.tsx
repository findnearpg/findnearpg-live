import { LocationPicker } from './LocationPicker';
import { ContinueBrowsing, roomLabel } from './Browsing';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AMENITIES, FOOD_LABELS, FOOD_POLICIES, BUDGET_PRESETS, GENDER_LABELS, GENDER_POLICIES, SORT_OPTIONS, type ListingSummary } from '@findnearpg/shared';
import { inr } from '../format';
import { useLayoutWidth, useReducedMotion } from '../hooks';
import { RoomArt } from './RoomArt';
import { ArrowRight, ChevronRight, MapPin, Search, SlidersHorizontal, Wallet, X } from '../icons';
import { ListingGrid } from '../ListingCard';
import { DEFAULT_FILTERS, SORT_LABELS, useSearch, type SearchFilters } from '../search-state';
import { colors, fonts, radii, space } from '../theme';
import { AppText, Button, Chip, EmptyState, ErrorState, Screen, Skeleton } from '../ui';

type City = { city: string; listings: number };
type SearchProps = {
  cities: City[];
  filters: SearchFilters;
  onApply: (filters: SearchFilters) => void;
};

export function RoomFilters({ filters, patch }: {
  filters: SearchFilters;
  patch: (values: Partial<SearchFilters>) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <AppText bold>Room preference</AppText>
      <View style={styles.wrap}>
        {[1, 2, 3, 4, 5, 6].map(sharing => (
          <Chip key={sharing} label={roomLabel(sharing)} selected={filters.sharing === sharing}
            onPress={() => patch({ sharing: filters.sharing === sharing ? null : sharing })} />
        ))}
        <Chip label="Beds available" selected={filters.available}
          onPress={() => patch({ available: !filters.available })} />
      </View>
      <AppText bold>Meals</AppText>
      <View style={styles.wrap}>
        {FOOD_POLICIES.map(food => (
          <Chip key={food} label={FOOD_LABELS[food]} selected={filters.food === food}
            onPress={() => patch({ food: filters.food === food ? null : food })} />
        ))}
      </View>
      <AppText bold>Must-have amenities</AppText>
      <View style={styles.wrap}>
        {AMENITIES.map(name => {
          const selected = filters.amenities.includes(name);
          return <Chip key={name} label={name} selected={selected}
            onPress={() => patch({ amenities: selected ? filters.amenities.filter(item => item !== name)
              : [...filters.amenities, name].sort() })} />;
        })}
      </View>
    </View>
  );
}

const shortcuts = [
  { label: 'Single room', art: 'single', tint: colors.accentSoft, ink: colors.accent, values: { sharing: 1 } },
  { label: '2-sharing', art: 'twin', tint: colors.infoSoft, ink: colors.info, values: { sharing: 2 } },
  { label: 'Open beds', art: 'available', tint: colors.successSoft, ink: colors.secondary, values: { available: true } },
  { label: 'Top rated', art: 'rating', tint: colors.warningSoft, ink: colors.warning, values: { sort: 'rating' } },
] as const;

export function RoomShortcuts({ browse }: { browse: (values: Partial<SearchFilters>) => void }) {
  const { width } = useLayoutWidth();
  const compact = width < 600 || (width >= 740 && width < 880);
  const artWidth = width < 370 ? 40 : compact ? 52 : width < 980 ? 64 : 86;
  return (
    <View style={[styles.wrap, { gap: compact ? 10 : 16 }]}>
      {shortcuts.map(({ label, art, tint, ink, values }) => (
        <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => browse(values)}
          style={({ pressed }) => [styles.shortcut, {
            flexBasis: width < 740 ? '45%' : '21%', padding: width < 360 ? 9 : compact ? 12 : 18,
            backgroundColor: tint, borderColor: pressed ? ink : 'transparent',
          }]}>
          <View style={{ flex: 1, gap: compact ? 6 : 10 }}>
            <AppText bold variant={compact ? 'caption' : 'body'} style={{ color: ink }}>{label}</AppText>
            <ArrowRight size={compact ? 16 : 19} color={ink} />
          </View>
          <RoomArt kind={art} ink={ink} width={artWidth} />
        </Pressable>
      ))}
    </View>
  );
}

function FilterSheet({ cities, filters, onApply, close }: SearchProps & { close: () => void }) {
  const [draft, setDraft] = useState(filters);
  const reduced = useReducedMotion();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const patch = (values: Partial<SearchFilters>) => setDraft(current => ({ ...current, ...values }));
  return (
    <Modal transparent visible animationType={reduced ? 'none' : 'slide'} onRequestClose={close}>
      <View style={[styles.overlay, { paddingTop: top + 12, paddingLeft: left, paddingRight: right }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(bottom, 12) }]}>
          <View style={styles.heading}>
            <AppText variant="title" accessibilityRole="header">Filters</AppText>
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close filters" style={styles.icon}>
              <X size={22} color={colors.heading} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 12, paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
            <AppText bold>City</AppText>
            <View style={styles.wrap}>
              <Chip label="All cities" selected={!draft.city} onPress={() => patch({ city: '', area: '' })} />
              {cities.map(({ city }) => (
                <Chip key={city} label={city} selected={draft.city === city}
                  onPress={() => patch({ city, area: city === draft.city ? draft.area : '' })} />
              ))}
            </View>
            <AppText bold>PG type</AppText>
            <View style={styles.wrap}>
              <Chip label="All" selected={draft.gender === 'any'} onPress={() => patch({ gender: 'any' })} />
              {GENDER_POLICIES.map(gender => (
                <Chip key={gender} label={GENDER_LABELS[gender]} selected={draft.gender === gender}
                  onPress={() => patch({ gender })} />
              ))}
            </View>
            <RoomFilters filters={draft} patch={patch} />
            <AppText bold>Monthly budget</AppText>
            <View style={styles.wrap}>
              <Chip label="Any budget" selected={draft.maxRent === null} onPress={() => patch({ maxRent: null })} />
              {BUDGET_PRESETS.map(maxRent => (
                <Chip key={maxRent} label={'Up to ' + inr(maxRent)} selected={draft.maxRent === maxRent}
                  onPress={() => patch({ maxRent })} />
              ))}
            </View>
            <AppText bold>Sort by</AppText>
            <View style={styles.wrap}>
              {SORT_OPTIONS.map(sort => (
                <Chip key={sort} label={SORT_LABELS[sort]} selected={draft.sort === sort}
                  onPress={() => patch({ sort })} />
              ))}
            </View>
          </ScrollView>
          <View style={[styles.inline, { paddingTop: space.sm, borderTopWidth: 1, borderColor: colors.border }]}>
            <Button label="Reset" variant="ghost" onPress={() => setDraft({ ...DEFAULT_FILTERS, city: '' })} />
            <View style={{ flex: 1 }}><Button label="Show PGs" onPress={() => onApply(draft)} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function MobileSearchBar({ cities, filters, onApply }: SearchProps) {
  const [area, setArea] = useState(filters.area);
  const [open, setOpen] = useState(false);
  const apply = (next: SearchFilters) => {
    Keyboard.dismiss();
    setArea(next.area);
    setOpen(false);
    onApply(next);
  };
  const submit = () => apply({ ...filters, area: area.trim() });
  const filtered = !!filters.food || filters.amenities.length > 0 || filters.available || filters.sharing !== null || filters.gender !== 'any' || filters.maxRent !== null || filters.sort !== 'relevance';
  return (
    <View style={styles.inline}>
      <View style={styles.inputBox}>
        <Pressable accessibilityLabel="Search PGs" accessibilityRole="button" onPress={submit} style={styles.icon}>
          <Search size={21} color={colors.heading} />
        </Pressable>
        <TextInput
          accessibilityLabel="Area or locality" placeholder={filters.city ? 'Search in ' + filters.city : 'Search by locality'}
          placeholderTextColor={colors.muted} maxLength={80} value={area} autoCapitalize="words"
          returnKeyType="search" onChangeText={setArea} onSubmitEditing={submit} style={styles.input}
        />
        {area.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear locality" style={styles.icon}
            onPress={() => filters.area ? apply({ ...filters, area: '' }) : setArea('')}>
            <X size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ expanded: open }}
        onPress={() => { Keyboard.dismiss(); setOpen(true); }}
        style={({ pressed }) => [styles.filterButton, pressed && { backgroundColor: colors.accentPressed }]}>
        <SlidersHorizontal size={21} color={colors.white} />
        {filtered && <View style={styles.dot} />}
      </Pressable>
      {open && <FilterSheet cities={cities} filters={{ ...filters, area: area.trim() }}
        close={() => setOpen(false)} onApply={apply} />}
    </View>
  );
}

export function BudgetShortcuts({ title = 'Monthly budget', city = DEFAULT_FILTERS.city, area = '' }: { title?: string; city?: string; area?: string }) {
  const router = useRouter();
  const { setFilters } = useSearch();
  const browse = (maxRent: number) => {
    setFilters({ ...DEFAULT_FILTERS, city, area, maxRent });
    router.navigate('/search');
  };
  return (
    <View style={{ gap: 12 }}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.headingText}>{title}</AppText>
      <View style={styles.wrap}>
        {BUDGET_PRESETS.map(maxRent => (
          <Pressable key={maxRent} accessibilityRole="button" accessibilityLabel={'Up to ' + inr(maxRent) + ' per month'}
            style={({ pressed }) => [styles.budget, pressed && styles.pressed]} onPress={() => browse(maxRent)}>
            <Wallet size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" muted>Up to</AppText>
              <AppText bold>{inr(maxRent)}</AppText>
            </View>
            <ChevronRight size={16} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function MobileHome({ city, area, featured, cities, loading, error, reload }: {
  city: string;
  area: string;
  featured: ListingSummary[];
  cities: City[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}) {
  const router = useRouter();
  const { setFilters } = useSearch();
  const localities = [...new Set(featured.map(item => item.area))];
  const browse = (values: Partial<SearchFilters>) => {
    setFilters({ ...DEFAULT_FILTERS, city, area, ...values });
    router.navigate('/search');
  };
  return (
    <Screen wide testID="home-screen" onRefresh={reload} refreshing={loading && featured.length > 0}>
      <View style={styles.hero}>
        <LocationPicker cities={cities} />
        {city === 'Bengaluru' && <Image source={require('../../assets/bengaluru.webp')} contentFit="contain"
          accessible={false} style={{ width: '100%', maxWidth: 460, aspectRatio: 1320 / 411, alignSelf: 'center' }} />}
        <MobileSearchBar key={JSON.stringify([city, area])} filters={{ ...DEFAULT_FILTERS, city, area }} onApply={browse} cities={cities} />
      </View>
      <RoomShortcuts browse={browse} />
      {localities.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" contentContainerStyle={styles.inline}>
          {localities.map(area => (
            <Pressable key={area} accessibilityLabel={area} accessibilityRole="button"
              onPress={() => browse({ area })} style={({ pressed }) => [styles.area, pressed && styles.pressed]}>
              <MapPin size={15} color={colors.accent} />
              <AppText variant="caption" bold>{area}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={{ gap: 6 }}>
        <View style={styles.heading}>
          <AppText variant="subtitle" accessibilityRole="header" style={styles.headingText}>Featured PGs</AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={'View all ' + city + ' PGs'}
            onPress={() => browse({})} style={styles.link}>
            <AppText variant="small" bold accent>View all</AppText>
            <ArrowRight size={16} color={colors.accent} />
          </Pressable>
        </View>
        {loading && !featured.length ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading featured PGs" style={{ gap: 10 }}>
            <Skeleton height={180} /><Skeleton height={19} width="78%" /><Skeleton height={15} width="50%" />
          </View>
        ) : error ? <ErrorState message={error} onRetry={reload} /> : featured.length ? (
          <ListingGrid items={featured} carousel />
        ) : <EmptyState title={city || area ? 'No listings in ' + (area || city) + ' yet' : 'No listings yet'} body="Explore rooms in other cities."
          actionLabel="Search all cities" onAction={() => browse({ city: '', area: '' })} />}
      </View>
      <ContinueBrowsing />
      <BudgetShortcuts city={city} area={area} />
      <AppText variant="caption" muted>
        {featured.some(item => item.isDemo) ? 'Demo PGs use sample details and stock photos. ' : ''}
        Monthly rent excludes the deposit.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.sand, padding: 12, paddingTop: 16, borderRadius: radii.lg, gap: 8 },
  shortcut: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: radii.lg },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingText: { flexShrink: 1, fontSize: 20, lineHeight: 26 },
  inputBox: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radii.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, minHeight: 50 },
  input: { flex: 1, fontFamily: fonts.text, fontSize: 15, color: colors.text, paddingVertical: 8, paddingHorizontal: 0, minHeight: 46 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterButton: { height: 50, width: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: radii.md },
  dot: { position: 'absolute', top: 8, right: 8, width: 7, height: 7, backgroundColor: colors.white, borderRadius: 5 },
  area: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12,
    backgroundColor: colors.sand, borderRadius: radii.pill },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  budget: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexBasis: '46%', gap: 9,
    borderRadius: radii.md, padding: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.accentSoft },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 600, maxHeight: '94%', paddingHorizontal: space.md, paddingTop: 10,
    borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, backgroundColor: colors.surface },
});
