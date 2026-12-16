import { LocationPicker } from '../../src/renter/LocationPicker';
import { ContinueBrowsing } from '../../src/renter/Browsing';
import { useRouter } from 'expo-router';
import { nativeRole, openOwnerSite, portal } from '../../src/portal';
import { MobileHome, RoomShortcuts } from '../../src/renter/Discovery';
import { MobileApps } from '../../src/StoreLinks';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, TextInput, View, StyleSheet } from 'react-native';
import { BUDGET_PRESETS, GENDER_LABELS, GENDER_POLICIES, type GenderPolicy } from '@findnearpg/shared';
import { endpoints } from '../../src/api';
import { ListingGrid } from '../../src/ListingCard';
import { inr } from '../../src/format';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { DEFAULT_FILTERS, useSearch } from '../../src/search-state';
import { colors, fonts, layout, radii } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  ArrowRight,
  Search,
  MapPin,
  Wallet,
  Users,
  ChevronDown,
  ShieldCheck,
  Heart,
  CalendarDays,
} from '../../src/icons';
import { AppText, Button, Chip, ErrorState, Screen, Skeleton, focusRing } from '../../src/ui';

function HomeContent() {
  const router = useRouter();
  const { width, desktop } = useLayoutWidth();
  const horizontal = width >= 880;
  const size = horizontal ? (desktop ? 54 : 46) : Math.max(23, Math.min(39, Math.floor((width - 68) / 11.3)));
  const heading = { fontSize: size, lineHeight: Math.ceil(size * 1.12), letterSpacing: -size * 0.045, color: colors.heading };
  const [focused, setFocused] = useState(false);
  const { filters, setFilters } = useSearch();
  const { city: cityChoice, area: localityChoice } = filters;
  const [area, setArea] = useState(localityChoice);
  const [budget, setBudget] = useState<number | null>(null);
  const [gender, setGender] = useState<GenderPolicy | 'any'>('any');
  const [open, setOpen] = useState<'budget' | 'gender' | null>(null);
  const { data, loading, error, reload } = useQuery(async (signal) => {
    const [featured, cities] = await Promise.all([
      endpoints.search('city=' + encodeURIComponent(cityChoice) + '&area=' + encodeURIComponent(localityChoice) + '&sort=relevance&page=1&pageSize=4', signal),
      endpoints.cities(signal),
    ]);
    return { featured, cities, cityChoice, localityChoice };
  }, [cityChoice, localityChoice]);
  const featured = data?.cityChoice === cityChoice && data.localityChoice === localityChoice ? data.featured.items : [];
  if (nativeRole === 'tenant') {
    return <MobileHome city={cityChoice} area={localityChoice} featured={featured} cities={data?.cities.items ?? []}
      loading={loading} error={error} reload={reload} />;
  }
  const localities = featured.filter((item, index) => featured.findIndex(other =>
    other.area === item.area && other.city === item.city) === index);
  const showSkyline = cityChoice === 'Bengaluru';
  const find = (locality = area, city = cityChoice, reset = false) => {
    setOpen(null);
    setFilters({
      ...DEFAULT_FILTERS,
      city,
      area: locality.trim(),
      gender: reset ? 'any' : gender,
      maxRent: reset ? null : budget,
    });
    router.navigate('/search');
  };
  const gutter = width < 380 ? 14 : width < 600 ? 16 : 20;
  const roomColumns = width >= 1120 ? 4 : width >= 855 ? 3 : width >= 590 ? 2 : 1;
  const container = { paddingHorizontal: gutter };
  const choice = (key: 'budget' | 'gender') => {
    const isBudget = key === 'budget';
    const Icon = isBudget ? Wallet : Users;
    return (
      <Pressable
        accessibilityRole="button"
        aria-expanded={open === key}
        accessibilityState={{ expanded: open === key }}
        onPress={() => setOpen(open === key ? null : key)}
        style={[
          styles.choice,
          (horizontal || !isBudget) && styles.rule,
          { flex: 1, backgroundColor: open === key ? colors.accentSoft : colors.surface },
        ]}
      >
        {width >= 380 && <Icon size={19} color={colors.accent} />}
        <View style={{ flex: 1, gap: 2 }}>
          {horizontal && (
            <AppText variant="caption" muted>
              {isBudget ? 'Monthly rent' : 'PG type'}
            </AppText>
          )}
          <AppText variant="small" bold>
            {isBudget
              ? budget
                ? 'Up to ' + inr(budget)
                : 'Any budget'
              : gender === 'any'
                ? 'Everyone'
                : GENDER_LABELS[gender]}
          </AppText>
        </View>
        <ChevronDown size={16} color={colors.muted} />
      </Pressable>
    );
  };
  return (
    <Screen bleed testID="home-screen">
      <View style={{ backgroundColor: colors.sand }}>
        <View style={{ position: 'absolute', bottom: 0, width: '100%', height: horizontal ? 42 : 36, backgroundColor: colors.surface }} />
        <View style={[styles.container, container]}>
          <View
            style={{
              justifyContent: 'center',
              minHeight: horizontal ? (desktop ? 284 : 242) : 0,
              paddingBottom: showSkyline ? 0 : 20,
              paddingTop: horizontal ? 24 : 14,
            }}
          >
            <View
              style={{ width: horizontal && showSkyline ? '43%' : '100%', gap: horizontal ? 16 : 4, paddingBottom: horizontal ? 26 : 0, alignItems: horizontal ? 'flex-start' : 'center' }}
            >
              <View accessibilityRole="header" style={{ flexDirection: horizontal ? 'column' : 'row', alignItems: horizontal ? 'flex-start' : 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 7, maxWidth: '100%' }}>
                <AppText variant="display" style={heading}>
                  Find your PG in
                </AppText>
                <LocationPicker heading={{ ...heading, color: colors.accent }} cities={data?.cities.items ?? []} onSelect={place => {
                  setArea(place.area);
                  setOpen(null);
                }} />
              </View>
              <AppText
                muted
                center={!horizontal}
                style={{ fontSize: horizontal ? 17 : 14, lineHeight: horizontal ? 26 : 21, maxWidth: horizontal ? 390 : 350 }}
              >
                Compare rents, shortlist rooms and arrange a visit with the owner.
              </AppText>
            </View>
            {showSkyline && <Image
              accessibilityLabel="Bengaluru skyline"
              priority="high"
              contentFit="contain"
              source={require('../../assets/bengaluru.webp')}
              style={[
                { aspectRatio: 1320 / 411, alignSelf: 'flex-end' },
                horizontal
                  ? { position: 'absolute', bottom: -1, right: 0, width: '57%' }
                  : { width: '100%', maxWidth: 520, marginTop: 14, alignSelf: 'center' },
              ]}
            />}
          </View>
          <View
            style={[
              styles.searchBox,
              !horizontal && { padding: 10 },
              {
                flexDirection: horizontal ? 'row' : 'column',
                alignItems: horizontal ? 'center' : 'stretch',
                gap: horizontal ? 6 : 8,
              },
            ]}
          >
            <View
              style={[
                styles.inputArea,
                focusRing(focused),
                horizontal ? { flex: 1.8 } : { borderBottomWidth: 1, borderBottomColor: colors.border },
              ]}
            >
              <MapPin size={22} color={colors.accent} />
              <View style={{ flex: 1, gap: 2 }}>
                {horizontal && (
                  <AppText muted variant="caption">
                    Locality
                  </AppText>
                )}
                <TextInput
                  accessibilityLabel="Area or locality"
                  placeholder="Search area or locality"
                  value={area}
                  maxLength={80}
                  onChangeText={setArea}
                  onFocus={() => { setFocused(true); setOpen(null); }}
                  onBlur={() => setFocused(false)}
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  returnKeyType="search"
                  onSubmitEditing={() => find()}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', ...(horizontal ? { flex: 2.35 } : {}) }}>
              {choice('budget')}
              {choice('gender')}
            </View>
            <Button
              icon={<Search size={19} color={colors.white} />}
              label="Search PGs"
              onPress={() => find()}
            />
          </View>
        </View>
      </View>
      <View style={[styles.container, container]}>
        {open ? (
          <View style={styles.options}>
            {open === 'budget'
              ? [null, ...BUDGET_PRESETS].map((n) => (
                  <Chip
                    key={String(n)}
                    selected={budget === n}
                    label={n ? 'Up to ' + inr(n) : 'Any budget'}
                    onPress={() => {
                      setBudget(n);
                      setOpen(null);
                    }}
                  />
                ))
              : (['any', ...GENDER_POLICIES] as const).map((n) => (
                  <Chip
                    key={n}
                    selected={n === gender}
                    label={n === 'any' ? 'Everyone' : GENDER_LABELS[n]}
                    onPress={() => {
                      setGender(n);
                      setOpen(null);
                    }}
                  />
                ))}
          </View>
        ) : null}
        {localities.length > 0 && (
          <View style={[styles.row, { marginTop: 6, columnGap: horizontal ? 20 : 12, justifyContent: width < 600 ? 'center' : 'flex-start' }]}>
            {width >= 600 && <AppText variant="caption" muted>Explore areas</AppText>}
            {localities.map(({ city, area: name, id }) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => find(name, city)}
                style={styles.link}
              >
                <AppText variant="caption" bold accent>
                  {cityChoice ? name : name + ', ' + city}
                </AppText>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <View style={[styles.container, container, { gap: horizontal ? 20 : 16, paddingTop: localities.length ? (horizontal ? 14 : 6) : 24 }]}>
        <RoomShortcuts browse={values => {
          setFilters({ ...DEFAULT_FILTERS, city: cityChoice, area: area.trim(), gender, maxRent: budget, ...values });
          router.navigate('/search');
        }} />
        {featured.length > 0 && <View style={[styles.row, { justifyContent: 'space-between', marginTop: 6 }]}>
          <AppText
            variant="title"
            accessibilityRole="header"
            style={{ flex: 1, fontSize: horizontal ? 25 : 20 }}
          >
            Featured PGs
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={['View all', localityChoice, cityChoice, 'PGs'].filter(Boolean).join(' ')}
            style={styles.link}
            onPress={() => find(localityChoice, cityChoice, true)}
          >
            <AppText bold accent variant="small">
              View all
            </AppText>
            <ArrowRight size={17} color={colors.accent} />
          </Pressable>
        </View>}
        {loading ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading listings" accessibilityState={{ busy: true }}
            style={{ flexDirection: 'row', gap: 20, paddingTop: 12 }}>
            {Array.from({ length: roomColumns }, (_, index) => (
              <View key={index} style={{ flex: 1, gap: 12 }}>
                <Skeleton height={154} radius={radii.lg} />
                <Skeleton height={18} width="72%" />
                <Skeleton height={14} width="46%" />
              </View>
            ))}
          </View>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : featured.length ? (
          <ListingGrid items={featured} />
        ) : (
          <View style={[styles.noListings, { alignItems: horizontal ? 'center' : 'flex-start', flexDirection: horizontal ? 'row' : 'column' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, ...(horizontal ? { flex: 1 } : {}) }}>
              {width >= 520 && <View style={styles.emptyIcon}><Search color={colors.accent} size={24} /></View>}
              <View style={{ flex: 1, gap: 5 }}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {localityChoice || cityChoice ? 'No listings in ' + (localityChoice || cityChoice) + ' yet' : 'No listings yet'}
                </AppText>
                <AppText muted variant="small">New rooms will appear here once approved. Save a search to check back later.</AppText>
              </View>
            </View>
            <Button label="Search all cities" variant="secondary" icon={<ArrowRight size={17} color={colors.heading} />}
              onPress={() => find('', '', true)} />
          </View>
        )}
        <ContinueBrowsing />
        {featured.some((item) => item.isDemo) && (
          <AppText variant="caption" muted>
            Demo listings use sample details and stock photos. Rent is monthly and excludes deposits.
          </AppText>
        )}
        {(data?.cities.items.length ?? 0) > 1 && (
          <View style={styles.options}>
            {data?.cities.items.map((c) => (
              <Chip
                key={c.city}
                label={c.city + ' (' + c.listings + ')'}
                onPress={() => find('', c.city, true)}
              />
            ))}
          </View>
        )}
        <View
          style={{
            flexDirection: horizontal ? 'row' : 'column',
            gap: 20,
            paddingVertical: 24,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          {(
            [
              [ShieldCheck, 'Verified contact', 'Owner numbers appear after verification.'],
              [Heart, 'Save your favourites', 'Compare rent and meals from your shortlist.'],
              [CalendarDays, 'Request a visit', 'Choose a day and track the owner’s reply.'],
            ] as const
          ).map(([Icon, title, body]) => (
            <View
              key={title}
              style={{ flexDirection: 'row', gap: 12, ...(horizontal ? { flex: 1 } : {}) }}
            >
              <View style={styles.featureIcon}><Icon size={21} color={colors.secondary} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText bold>{title}</AppText>
                <AppText variant="small" muted>
                  {body}
                </AppText>
              </View>
            </View>
          ))}
        </View>
        <MobileApps />
        {portal === 'tenant' && <View
          style={[
            styles.row,
            { backgroundColor: colors.surfaceAlt, padding: 22, borderRadius: radii.md, gap: 14 },
          ]}
        >
          <View style={{ flexGrow: 1, flexBasis: 240, gap: 5 }}>
            <AppText variant="subtitle">Own a PG?</AppText>
            <AppText variant="small" muted>
              List your rooms, set sharing prices and manage visit requests.
            </AppText>
          </View>
          <Button label="List your PG" onPress={openOwnerSite} />
        </View>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  searchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#ECE2D9',
    borderRadius: radii.lg,
    padding: 15,
    boxShadow: '0 8px 24px rgba(68, 41, 21, 0.09), 0 2px 5px rgba(68, 41, 21, 0.035)',
  },
  featureIcon: { padding: 12, borderRadius: radii.pill, backgroundColor: colors.successSoft },
  noListings: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: 22, borderRadius: radii.lg, gap: 16, marginTop: 10 },
  emptyIcon: { padding: 14, backgroundColor: colors.accentSoft, borderRadius: radii.pill },
  inputArea: {
    borderRadius: radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 48,
    gap: 12,
  },
  input: { fontFamily: fonts.medium, fontSize: 16, minHeight: 26, padding: 0, color: colors.text },
  choice: { flexDirection: 'row', minHeight: 46, alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  rule: { borderLeftColor: colors.border, borderLeftWidth: 1, paddingHorizontal: 12 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
export default function HomeScreen() {
  return (
    <TabGate>
      <HomeContent />
    </TabGate>
  );
}
