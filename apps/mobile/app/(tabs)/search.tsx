import { ComingSoon, AreaTag } from '../../src/renter/CityAvailability';
import { isComingSoon } from '../../src/renter/places';
import { Nearby } from '../../src/renter/Nearby';
import { LocationPicker } from '../../src/renter/LocationPicker';
import { describeSearch, SaveSearch } from '../../src/renter/Browsing';
import { MapPin, SlidersHorizontal } from '../../src/icons';
import { BUDGET_PRESETS, SORT_OPTIONS } from '@findnearpg/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints } from '../../src/api';
import { inr, rent } from '../../src/format';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { ListingGrid } from '../../src/ListingCard';
import { SORT_LABELS, useSearch } from '../../src/search-state';
import { nativeRole } from '../../src/portal';
import { MobileSearchBar, RoomFilters } from '../../src/renter/Discovery';
import { colors, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingList,
  Screen,
  Segmented,
} from '../../src/ui';

const mobile = nativeRole === 'tenant';

const GENDER_OPTIONS = [
  { label: 'All', value: 'any' },
  { label: 'Boys', value: 'boys' },
  { label: 'Girls', value: 'girls' },
  { label: 'Co-ed', value: 'coed' },
] as const;

function SearchContent() {
  const [expanded, setExpanded] = useState(() => !nativeRole && typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('interactive') === 'filters');
  const { wide, width } = useLayoutWidth();
  const compactActions = width < 360;
  const {
    filters,
    setFilters,
    reset,
    items,
    total,
    loading,
    loadingMore,
    pageFailed,
    error,
    hasMore,
    activeFilters,
    reload,
    loadMore,
  } = useSearch();
  const [largePhotos, setLargePhotos] = useState(false);
  const cities = useQuery((signal) => endpoints.cities(signal), []);
  const cityOptions = cities.data?.items ?? [];

  if (cities.data && !cities.error && isComingSoon(filters.city, cityOptions)) {
    return <ComingSoon cities={cityOptions} />;
  }
  const inventoryOnly = !filters.cell && activeFilters === Number(!!filters.city) + Number(!!filters.area) + Number(filters.sort !== 'relevance');
  const emptyArea = inventoryOnly && !loading && !error && items.length === 0;
  const clearAll = reset;
  const summary = describeSearch(filters);
  const resultTitle = loading ? 'Searching…' : error && !items.length
    ? 'Search unavailable' : `${total} PG${total === 1 ? '' : 's'} found`;
  return (
    <Screen wide title={mobile ? 'Search' : undefined} testID="search-screen" onRefresh={reload} refreshing={loading && items.length > 0}>
      {mobile ? (
        <MobileSearchBar cities={cityOptions} filters={filters} onApply={setFilters} />
      ) : <Card style={{ flexDirection: width < 520 ? 'column' : 'row', alignItems: width < 520 ? 'stretch' : 'center', gap: space.xs, padding: space.sm }}>
          <View style={width < 520 ? undefined : { flex: 1 }}>
            <LocationPicker cities={cityOptions} onSelect={() => setExpanded(false)} />
          </View>
          <Button
            label={expanded ? 'Hide filters' : 'Filters'}
            size={compactActions ? 'small' : 'regular'}
            expanded={expanded}
            variant="secondary"
            icon={compactActions && expanded ? undefined : <SlidersHorizontal size={17} />}
            onPress={() => setExpanded(!expanded)}
          />
      </Card>}
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs }}>
        {!!filters.area && <AreaTag />}
        <Nearby cities={cityOptions} />
      </View>
      {!mobile && expanded && (
        <Card style={{ gap: space.md }}>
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

          <RoomFilters filters={filters} patch={setFilters} />
          <Button label="Clear filters" variant="ghost" size="small" onPress={clearAll} />
        </Card>
      )}

      {emptyArea ? (
        <Card style={{ alignItems: 'center', padding: space.xl, gap: space.md }}>
          <View style={{ backgroundColor: colors.sand, padding: space.md, borderRadius: 40 }}>
            <MapPin color={colors.accent} size={28} />
          </View>
          <View style={{ gap: space.xs, maxWidth: 460 }} accessibilityLiveRegion="polite">
            <AppText variant="title" center accessibilityRole="header" headingLevel={1}>{filters.area || filters.city ? 'No PGs listed in ' + (filters.area || filters.city) + ' yet' : 'No listings yet'}</AppText>
            <AppText muted center>Save this search on this device to check back later, or explore {filters.area ? 'other areas' + (filters.city ? ' in ' + filters.city : '') : 'other cities'}.</AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm }}>
            <Button label={filters.area && filters.city ? 'Browse ' + filters.city : 'Browse all cities'} size="small" onPress={() => setFilters({ area: '', city: filters.area ? filters.city : '' })} />
            <SaveSearch compact />
          </View>
        </Card>
      ) : mobile ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
            <AppText variant="subtitle" accessibilityRole="header">
              {resultTitle}
            </AppText>
            <AppText muted variant="caption">{summary}</AppText>
          </View>
          {activeFilters > 0 && <Button label="Reset" variant="ghost" size="small" onPress={clearAll} />}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
          <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: 4 }}>
            <AppText variant="title" accessibilityRole="header" headingLevel={1} accessibilityLiveRegion="polite">
              {resultTitle}
            </AppText>
            <AppText muted variant="small">{summary}</AppText>
          </View>
          <SaveSearch compact />
        </View>
      )}

      {mobile && !emptyArea && <SaveSearch />}
      {mobile && !emptyArea && (
        <Segmented label="Results layout" value={largePhotos ? 'photos' : 'list'}
          options={[{ label: 'Compact list', value: 'list' }, { label: 'Large photos', value: 'photos' }]}
          onChange={value => setLargePhotos(value === 'photos')} />
      )}
      {loading && (!mobile || !items.length) ? <LoadingList rows={3} layout={mobile && !largePhotos ? 'rows' : 'listing'} /> : null}
      {!loading && error && !pageFailed ? (
        <ErrorState title={items.length ? 'Showing previous results' : 'Search did not load'} message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && items.length === 0 && !activeFilters && !emptyArea && (
        <EmptyState title="No listings yet" body="New rooms will appear here as owners publish them. Save this search to revisit it later." />
      )}
      {!loading && !error && items.length === 0 && !emptyArea && activeFilters > 0 ? (
        <EmptyState
          title="No PGs match those filters"
          body={filters.cell ? 'Try a larger distance or clear distance to include PGs without a pin.'
            : 'Try a wider budget, another area, or clear the filters to see every approved PG.'}
          actionLabel="Clear filters"
          onAction={clearAll}
        />
      ) : null}
      {(!loading || mobile) && items.length > 0 ? (
        <View style={{ gap: space.md }}>
          <ListingGrid match={filters} items={items} largePhotos={largePhotos} />

          {hasMore && <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
            <AppText muted style={{ flex: 1, fontSize: 13 }}>
              Showing {items.length} of {total}
            </AppText>
            {hasMore && !loading && (!error || pageFailed) ? (
              <Button
                label={loadingMore ? 'Loading…' : pageFailed ? 'Retry next page' : 'Load more'}
                variant="secondary"
                size="small"
                loading={loadingMore}
                onPress={loadMore}
              />
            ) : null}
          </View>}
          <AppText muted style={{ fontSize: 12.5 }}>
            Rents are monthly and exclude the deposit. Lowest rent shown:{' '}
            {rent(Math.min(...items.map((item) => item.minRent)))}.
          </AppText>
        </View>
      ) : null}

      {!mobile && <View style={{ height: 8 }} />}
      {error && pageFailed ? (
        <AppText style={{ color: colors.danger, fontSize: 13 }}>
          Could not load more results. {error}
        </AppText>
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
