import { useRouter } from 'expo-router';
import { BUDGET_PRESETS, SORT_OPTIONS } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints } from '../../src/api';
import { inr, rent } from '../../src/format';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { ListingCard } from '../../src/ListingCard';
import { useSearch } from '../../src/search-state';
import { colors, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  LoadingList,
  Screen,
  Segmented,
} from '../../src/ui';

const SORT_LABELS: Record<(typeof SORT_OPTIONS)[number], string> = {
  relevance: 'Recommended',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  rating: 'Best rated',
};

const GENDER_OPTIONS = [
  { label: 'All', value: 'any' },
  { label: 'Boys', value: 'boys' },
  { label: 'Girls', value: 'girls' },
  { label: 'Co-ed', value: 'coed' },
] as const;

function SearchContent() {
  const router = useRouter();
  const { wide } = useLayoutWidth();
  const {
    filters,
    setFilters,
    reset,
    items,
    total,
    loading,
    loadingMore,
    error,
    hasMore,
    activeFilters,
    reload,
    loadMore,
  } = useSearch();
  const [areaInput, setAreaInput] = useState(filters.area);

  const cities = useQuery((signal) => endpoints.cities(signal), []);
  const cityOptions = cities.data?.items ?? [];

  const submitArea = () => {
    const next = areaInput.trim();
    if (next === filters.area) reload();
    else setFilters({ area: next });
  };

  const clearAll = () => {
    setAreaInput('');
    reset();
  };

  const summary = [
    filters.city || 'All cities',
    filters.area.trim() ? `“${filters.area.trim()}”` : null,
    filters.gender !== 'any' ? GENDER_OPTIONS.find((option) => option.value === filters.gender)?.label : null,
    filters.maxRent ? `under ${inr(filters.maxRent)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen title="Search" testID="search-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: wide ? 38 : 30, lineHeight: wide ? 45 : 36 }}>
          Find a PG in your area.
        </AppText>
        <AppText muted>City, area, budget and who the PG is for — all in one place.</AppText>
      </View>

      <Card style={{ gap: space.md }}>
        <Field
          label="Area or locality"
          placeholder="Koramangala, HSR Layout, Indiranagar…"
          value={areaInput}
          onChangeText={setAreaInput}
          onSubmitEditing={submitArea}
          returnKeyType="search"
          autoCapitalize="words"
          accessibilityHint="Search by area inside the selected city"
        />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip
            label={filters.city ? `City: ${filters.city}` : 'All cities'}
            selected={filters.city === ''}
            onPress={() => setFilters({ city: '', area: '' })}
            accessibilityHint="Clears the city filter"
          />
          {cityOptions.map((city) => (
            <Chip
              key={city.city}
              label={`${city.city} · ${city.listings}`}
              selected={filters.city === city.city}
              onPress={() => setFilters({ city: city.city })}
            />
          ))}
        </View>
        <Button label="Search PGs" onPress={submitArea} />

        <View style={{ gap: 6 }}>
          <AppText variant="label">Who is it for</AppText>
          <Segmented
            label="Gender preference"
            options={GENDER_OPTIONS.map((option) => ({ label: option.label, value: option.value }))}
            value={filters.gender}
            onChange={(gender) => setFilters({ gender })}
          />
        </View>

        <View style={{ gap: 6 }}>
          <AppText variant="label">Monthly budget</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip
              label="Any budget"
              selected={filters.maxRent === null}
              onPress={() => setFilters({ maxRent: null })}
            />
            {BUDGET_PRESETS.map((budget) => (
              <Chip
                key={budget}
                label={`Under ${inr(budget)}`}
                selected={filters.maxRent === budget}
                onPress={() => setFilters({ maxRent: budget })}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <AppText variant="label">Sort by</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SORT_OPTIONS.map((sort) => (
              <Chip
                key={sort}
                label={SORT_LABELS[sort]}
                selected={filters.sort === sort}
                onPress={() => setFilters({ sort })}
              />
            ))}
          </View>
        </View>

        <Button label="Clear filters" variant="ghost" size="small" onPress={clearAll} />
      </Card>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
            {loading ? 'Searching…' : `${total} PG${total === 1 ? '' : 's'} found`}
          </AppText>
          {activeFilters > 0 ? (
            <AppText muted style={{ fontSize: 13 }}>
              {activeFilters} filter{activeFilters === 1 ? '' : 's'} on
            </AppText>
          ) : null}
        </View>
        <AppText muted style={{ fontSize: 13.5 }} accessibilityLiveRegion="polite">
          {summary}
        </AppText>
      </View>

      {loading ? <LoadingList rows={3} /> : null}
      {!loading && error ? (
        <ErrorState
          title="Search did not load"
          message={error}
          onRetry={reload}
        />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No PGs match those filters"
          body="Try a wider budget, another area, or clear the filters to see every approved PG."
          actionLabel="Clear filters"
          onAction={clearAll}
        />
      ) : null}
      {!loading && !error && items.length > 0 ? (
        <View style={{ gap: space.md }}>
          <View
            style={{
              flexDirection: wide ? 'row' : 'column',
              flexWrap: 'wrap',
              gap: space.md,
            }}
          >
            {items.map((listing) => (
              <View key={listing.id} style={{ width: wide ? '48.5%' : '100%' }}>
                <ListingCard
                  listing={listing}
                  onPress={() => router.push(`/listing/${listing.id}`)}
                />
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <AppText muted style={{ flex: 1, fontSize: 13 }}>
              Showing {items.length} of {total}
            </AppText>
            {hasMore ? (
              <Button
                label={loadingMore ? 'Loading…' : 'Load more'}
                variant="secondary"
                size="small"
                loading={loadingMore}
                onPress={loadMore}
              />
            ) : null}
          </View>
          <AppText muted style={{ fontSize: 12.5 }}>
            Rents are monthly and exclude the deposit. Lowest rent in results:{' '}
            {rent(Math.min(...items.map((item) => item.minRent)))}.
          </AppText>
        </View>
      ) : null}

      <View style={{ height: 8 }} />
      {error && items.length > 0 ? (
        <AppText style={{ color: colors.danger, fontSize: 13 }}>Some results may be out of date.</AppText>
      ) : null}
    </Screen>
  );
}


export default function SearchScreen() {
  return (
    <TabGate>
      <SearchContent />
    </TabGate>
  );
}
