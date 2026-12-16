import { ComingSoon } from '../../src/renter/CityAvailability';
import { isComingSoon } from '../../src/renter/places';
import { LocationPicker } from '../../src/renter/LocationPicker';
import { ContinueBrowsing } from '../../src/renter/Browsing';
import { useRouter } from 'expo-router';
import { nativeRole, openOwnerSite, portal } from '../../src/portal';
import { MobileHome, RoomShortcuts } from '../../src/renter/Discovery';
import { SearchAnswers } from '../../src/renter/SearchAnswers';
import { MobileApps } from '../../src/StoreLinks';
import { Skyline } from '../../src/Skyline';
import { useState } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
import { BUDGET_PRESETS, GENDER_LABELS, GENDER_POLICIES, type GenderPolicy } from '@findnearpg/shared';
import { endpoints } from '../../src/api';
import { ListingGrid } from '../../src/ListingCard';
import { inr } from '../../src/format';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { DEFAULT_FILTERS, useSearch } from '../../src/search-state';
import { colors, layout, radii } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  ArrowRight,
  Search,
  Wallet,
  Users,
  ChevronDown,
  ShieldCheck,
  Heart,
  CalendarDays,
} from '../../src/icons';
import { AppText, Button, Chip, ErrorState, Screen, Skeleton } from '../../src/ui';

function HomeContent() {
  const router = useRouter();
  const { width, desktop } = useLayoutWidth();
  const horizontal = width >= 880;
  const inlineSearch = width >= 1120;
  const size = horizontal ? (desktop ? 54 : 46) : Math.max(23, Math.min(39, Math.floor((width - 68) / 11.3)));
  const heading = { fontSize: size, lineHeight: Math.ceil(size * 1.12), letterSpacing: -size * 0.045, color: colors.heading };
  const { filters, setFilters } = useSearch();
  const { city: cityChoice, area: localityChoice } = filters;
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
  if (data && !error && isComingSoon(cityChoice, data.cities.items)) {
    return <ComingSoon cities={data.cities.items} />;
  }
  if (nativeRole === 'tenant') {
    return <MobileHome city={cityChoice} area={localityChoice} featured={featured} cities={data?.cities.items ?? []}
      loading={loading} error={error} reload={reload} />;
  }
  const localities = featured.filter((item, index) => featured.findIndex(other =>
    other.area === item.area && other.city === item.city) === index);
  const showSkyline = cityChoice === 'Bengaluru';
  const find = (locality = localityChoice, city = cityChoice, reset = false) => {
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
  const featureWidth = (Math.min(width, layout.maxWidth) - 2 * gutter - 20 * (roomColumns - 1)) / roomColumns;
  const showAreas = localities.length > 0 || (loading && horizontal);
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
          inlineSearch && styles.inlineChoice,
          (inlineSearch || !isBudget) && styles.rule,
          { flex: 1, minWidth: 0, backgroundColor: open === key ? colors.accentSoft : colors.surface },
        ]}
      >
        {width >= 380 && <Icon size={19} color={colors.accent} />}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {inlineSearch && (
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
              <View accessibilityRole="header" aria-level={1} style={{ flexDirection: horizontal ? 'column' : 'row', alignItems: horizontal ? 'flex-start' : 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 7, maxWidth: '100%' }}>
                <AppText variant="display" style={heading}>
                  Find your PG in
                </AppText>
                <AppText variant="display" style={{ ...heading, color: colors.accent }}>{cityChoice || 'all cities'}</AppText>
              </View>
              <AppText
                muted
                center={!horizontal}
                style={{ fontSize: horizontal ? 17 : 14, lineHeight: horizontal ? 26 : 21, maxWidth: horizontal ? 390 : 350 }}
              >
                Compare rents, shortlist rooms and arrange a visit with the owner.
              </AppText>
            </View>
            {showSkyline && <Skyline horizontal={horizontal} />}
          </View>
          <View
            style={[
              styles.searchBox,
              !inlineSearch && { padding: width < 380 ? 8 : 12 },
              {
                flexDirection: inlineSearch ? 'row' : 'column',
                alignItems: inlineSearch ? 'center' : 'stretch',
                gap: inlineSearch ? 6 : 8,
              },
            ]}
          >
            <View style={inlineSearch ? { flex: 2.5, minWidth: 0 } : undefined}>
              <LocationPicker inline={inlineSearch} cities={data?.cities.items ?? []} onSelect={() => setOpen(null)} />
            </View>
            <View style={{ flexDirection: 'row', ...(inlineSearch ? { flex: 2.35, minWidth: 0 } : { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }) }}>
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
        {showAreas && (
          <View style={[styles.row, { marginTop: 6, columnGap: horizontal ? 20 : 12, justifyContent: width < 600 ? 'center' : 'flex-start' }]}>
            {width >= 600 && <AppText variant="caption" muted>Explore areas</AppText>}
            {!localities.length && <View style={{ minHeight: 44, justifyContent: 'center' }}><Skeleton width={220} height={14} /></View>}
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
      <View style={[styles.container, container, { gap: horizontal ? 20 : 16, paddingTop: showAreas ? (horizontal ? 14 : 6) : 24 }]}>
        {!localityChoice && <RoomShortcuts browse={values => {
          setFilters({ ...DEFAULT_FILTERS, city: cityChoice, area: localityChoice, gender, maxRent: budget, ...values });
          router.navigate('/search');
        }} />}
        {(loading || featured.length > 0) && <View style={[styles.row, { justifyContent: 'space-between', marginTop: 6, minHeight: 44 }]}>
          <AppText
            variant="title"
            accessibilityRole="header"
            style={{ flex: 1, fontSize: horizontal ? 25 : 20 }}
          >
            Featured PGs
          </AppText>
          {featured.length > 0 && <Pressable
            accessibilityRole="button"
            accessibilityLabel={['View all', localityChoice, cityChoice, 'PGs'].filter(Boolean).join(' ')}
            style={styles.link}
            onPress={() => find(localityChoice, cityChoice, true)}
          >
            <AppText bold accent variant="small">
              View all
            </AppText>
            <ArrowRight size={17} color={colors.accent} />
          </Pressable>}
        </View>}
        {loading ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading listings" accessibilityState={{ busy: true }}
            style={{ flexDirection: 'row', gap: 20 }}>
            {Array.from({ length: roomColumns }, (_, index) => (
              <View key={index} style={{ flex: 1, gap: 12 }}>
                <Skeleton height={Math.max(0, featureWidth / 1.55)} radius={radii.lg} />
                <View style={{ gap: 12, padding: 15 }}>
                  <Skeleton height={18} width="72%" />
                  <Skeleton height={14} width="46%" />
                  <Skeleton height={44} />
                </View>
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
                  {localityChoice ? 'No PGs listed in ' + localityChoice + ' yet' : cityChoice ? 'No listings in ' + cityChoice + ' yet' : 'No listings yet'}
                </AppText>
                <AppText muted variant="small">Try another locality or browse all available PGs in the city.</AppText>
              </View>
            </View>
            <Button label={localityChoice && cityChoice ? 'Browse ' + cityChoice : 'Search all cities'} variant="secondary" icon={<ArrowRight size={17} color={colors.heading} />}
              onPress={() => find('', localityChoice ? cityChoice : '', true)} />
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
              style={{ flexDirection: 'row', alignItems: 'flex-start', minWidth: 0, gap: 12,
                ...(horizontal ? { flex: 1 } : { width: '100%' }) }}
            >
              <View style={styles.featureIcon}><Icon size={21} color={colors.secondary} /></View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <AppText bold style={{ flexShrink: 1 }}>{title}</AppText>
                <AppText variant="small" muted style={{ flexShrink: 1 }}>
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
        <SearchAnswers />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  searchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 15,
    boxShadow: '0 4px 18px rgba(32,35,33,0.06)',
  },
  featureIcon: { padding: 12, flexShrink: 0, borderRadius: radii.pill, backgroundColor: colors.successSoft },
  noListings: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: 22, borderRadius: radii.lg, gap: 16, marginTop: 10 },
  emptyIcon: { padding: 14, backgroundColor: colors.accentSoft, borderRadius: radii.pill },
  choice: { flexDirection: 'row', minHeight: 56, alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 10 },
  inlineChoice: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 0, borderRadius: 0 },
  rule: { borderLeftColor: colors.border, borderLeftWidth: 1 },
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
