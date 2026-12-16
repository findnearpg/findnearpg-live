import { ZoneMap, ZoneToggle } from '../../src/renter/ZoneMap';
import { LocationPicker } from '../../src/renter/LocationPicker';
import { describeSearch, SaveSearch } from '../../src/renter/Browsing';
import { SlidersHorizontal, Search } from '../../src/icons';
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
  Field,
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
  const [expanded, setExpanded] = useState(false);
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
  const [areaInput, setAreaInput] = useState(filters.area);

  const [previousArea, setPreviousArea] = useState(filters.area);
  if (previousArea !== filters.area) {
    setPreviousArea(filters.area);
    setAreaInput(filters.area);
  }

  const cities = useQuery((signal) => endpoints.cities(signal), []);
  const cityOptions = cities.data?.items ?? [];

  const submitArea = () => {
    setExpanded(false);
    const next = areaInput.trim();
    if (next === filters.area) reload();
    else setFilters({ area: next });
  };

  const clearAll = () => {
    setAreaInput('');
    reset();
  };

  const summary = describeSearch(filters);
  const resultTitle = loading ? 'Searching…' : error && !items.length
    ? 'Search unavailable' : `${total} PG${total === 1 ? '' : 's'} found`;
  const location = (
    <LocationPicker cities={cityOptions} onSelect={place => {
      setAreaInput(place.area);
      setExpanded(false);
    }} />
  );

  return (
    <Screen wide title={mobile ? 'Search' : undefined} testID="search-screen" onRefresh={reload} refreshing={loading && items.length > 0}>
      {mobile ? (
        <>
          {location}
          <MobileSearchBar key={JSON.stringify([filters.city, filters.area])} cities={cityOptions} filters={filters} onApply={setFilters} />
        </>
      ) : <Card
        style={{
          flexDirection: wide ? 'row' : 'column',
          alignItems: wide ? 'flex-end' : 'stretch',
          gap: wide ? space.md : space.xs,
          padding: wide ? space.lg : space.sm,
        }}
      >
        <View style={wide ? { maxWidth: '27%' } : undefined}>
          {wide && <AppText bold variant="small" style={{ marginBottom: 4 }}>Location</AppText>}
          {location}
        </View>
        <View style={{ flex: wide ? 1 : undefined }}>
          <Field
            maxLength={80}
            label="Area or locality"
            placeholder="Search by area or locality"
            value={areaInput}
            onChangeText={setAreaInput}
            onSubmitEditing={submitArea}
            returnKeyType="search"
            autoCapitalize="words"
            accessibilityHint="Search by area inside the selected city"
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <View style={!wide && { flexGrow: 1 }}>
            <Button
              label="Search PGs"
              size={compactActions ? 'small' : 'regular'}
              icon={<Search size={18} color={colors.white} />}
              onPress={submitArea}
            />
          </View>
          <Button
            label={expanded ? 'Hide filters' : 'Filters'}
            size={compactActions ? 'small' : 'regular'}
            expanded={expanded}
            variant="secondary"
            icon={compactActions && expanded ? undefined : <SlidersHorizontal size={17} />}
            onPress={() => setExpanded(!expanded)}
          />
        </View>
      </Card>}
      {mobile && <ZoneMap />}
      {!mobile && expanded && (
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip
              label="All cities"
              selected={filters.city === ''}
              onPress={() => { setAreaInput(''); setFilters({ city: '', area: '' }); }}
              accessibilityHint="Clears the city filter"
            />
            {cityOptions.map((city) => (
              <Chip
                key={city.city}
                label={`${city.city} · ${city.listings}`}
                selected={filters.city === city.city}
                onPress={() => {
                  if (city.city !== filters.city) {
                    setAreaInput('');
                    setFilters({ city: city.city, area: '' });
                  }
                }}
              />
            ))}
          </View>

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

      {mobile ? (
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
            <AppText variant="title" accessibilityRole="header" accessibilityLiveRegion="polite">
              {resultTitle}
            </AppText>
            <AppText muted variant="small">{summary}</AppText>
          </View>
          <SaveSearch compact />
          <ZoneToggle compact={!wide} />
        </View>
      )}
      {!mobile && (filters.map || filters.cell) && <ZoneMap />}

      {mobile && <SaveSearch />}
      {mobile && (
        <Segmented label="Results layout" value={largePhotos ? 'photos' : 'list'}
          options={[{ label: 'Compact list', value: 'list' }, { label: 'Large photos', value: 'photos' }]}
          onChange={value => setLargePhotos(value === 'photos')} />
      )}
      {loading && (!mobile || !items.length) ? <LoadingList rows={3} layout={mobile && !largePhotos ? 'rows' : 'listing'} /> : null}
      {!loading && error && !pageFailed ? (
        <ErrorState title={items.length ? 'Showing previous results' : 'Search did not load'} message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && items.length === 0 && !activeFilters && (
        <EmptyState title="No listings yet" body="New rooms will appear here as owners publish them. Save this search to revisit it later." />
      )}
      {!loading && !error && items.length === 0 && activeFilters > 0 ? (
        <EmptyState
          title="No PGs match those filters"
          body="Try a wider budget, another area, or clear the filters to see every approved PG."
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
