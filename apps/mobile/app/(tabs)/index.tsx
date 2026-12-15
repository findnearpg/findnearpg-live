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
import { colors, fonts, layout, radii, shadow } from '../../src/theme';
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
import { AppText, Button, Chip, EmptyState, ErrorState, LoadingList, Screen } from '../../src/ui';

function HomeContent() {
  const router = useRouter();
  const { width, desktop } = useLayoutWidth();
  const horizontal = width >= 880;
  const heading = { fontSize: desktop ? 42 : width > 420 ? 34 : 28, lineHeight: desktop ? 52 : 40, letterSpacing: -1.3 };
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
  const gutter = width < 380 ? 14 : 20;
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
          horizontal && styles.rule,
          { flex: 1, backgroundColor: open === key ? colors.accentSoft : colors.surface },
        ]}
      >
        {width >= 360 && <Icon size={18} color={colors.muted} />}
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
      <View style={{ backgroundColor: colors.sand, borderBottomWidth: 1, borderBottomColor: '#F1E6D8' }}>
        <View style={[styles.container, container]}>
          <View
            style={{
              justifyContent: 'center',
              minHeight: horizontal && showSkyline ? (desktop ? 212 : 175) : 0,
              paddingBottom: showSkyline ? 0 : 18,
              paddingTop: horizontal ? 20 : 24,
            }}
          >
            <View
              style={{ width: horizontal && showSkyline ? '51%' : '100%', gap: 10, paddingBottom: horizontal ? 12 : 0 }}
            >
              <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 }}>
                <AppText variant="display" style={heading}>
                  Find a PG in
                </AppText>
                <LocationPicker heading={heading} cities={data?.cities.items ?? []} onSelect={place => {
                  setArea(place.area);
                  setOpen(null);
                }} />
              </View>
              <AppText
                muted
                style={{ fontSize: horizontal ? 17 : 14, lineHeight: horizontal ? 26 : 21 }}
              >
                Compare rooms, check rent and arrange a visit with the owner.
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
                  ? { position: 'absolute', bottom: -1, right: 0, width: '48%' }
                  : { width: '100%', maxWidth: 470, marginTop: 10, alignSelf: 'center' },
              ]}
            />}
          </View>
          <View
            style={[
              styles.searchBox,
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
                horizontal ? { flex: 1.8 } : { borderBottomWidth: 1, borderBottomColor: colors.border },
              ]}
            >
              <MapPin size={21} color={colors.accent} />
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
                  onFocus={() => setOpen(null)}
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
            <View style={[styles.row, { marginVertical: horizontal ? 12 : 8, columnGap: 16 }]}>
              <AppText variant="caption" muted>
                Explore areas
              </AppText>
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
          {!localities.length && <View style={{ height: 24 }} />}
        </View>
      </View>
      <View style={[styles.container, container, { gap: 18, paddingTop: horizontal ? 28 : 18 }]}>
        <RoomShortcuts browse={values => {
          setFilters({ ...DEFAULT_FILTERS, city: cityChoice, area: area.trim(), gender, maxRent: budget, ...values });
          router.navigate('/search');
        }} />
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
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
        </View>
        {loading ? (
          <LoadingList rows={2} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : featured.length ? (
          <ListingGrid items={featured} />
        ) : (
          <EmptyState
            title={localityChoice || cityChoice ? 'No listings in ' + (localityChoice || cityChoice) + ' yet' : 'No listings yet'}
            body="Browse all cities or come back for newly approved rooms."
            actionLabel="Search all cities"
            onAction={() => find('', '', true)}
          />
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
            paddingVertical: 28,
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
              <Icon size={23} color={colors.secondary} />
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
    borderColor: '#E7DCCF',
    borderRadius: radii.lg,
    padding: 12,
    ...shadow.raised,
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 48,
    gap: 12,
  },
  input: { fontFamily: fonts.medium, fontSize: 16, minHeight: 26, padding: 0, color: colors.text },
  choice: { flexDirection: 'row', minHeight: 46, alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  rule: { borderLeftColor: colors.border, borderLeftWidth: 1, paddingHorizontal: 16 },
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
