import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cityNames, currentPlace } from './current-place';
import { googleAreaNames } from './google-places';
import { isComingSoon, normalizeCity as normalize, popularCities, type City } from './places';
import { endpoints } from '../api';
import { ChevronDown, MapPin, Search, X } from '../icons';
import { useSearch } from '../search-state';
import { colors, space } from '../theme';
import { AppText, Button, Chip, Field } from '../ui';

type Place = { city: string; area: string };
type Props = { cities: City[]; onSelect?: (place: Place) => void };
const web = Platform.OS === 'web';
const label = ({ city, area }: Place) => [area, city].filter(Boolean).join(', ') || 'All cities';

type Mode = 'city' | 'area';

export function LocationPicker({ inline = false, ...props }: Props & { cityOnly?: boolean; inline?: boolean }) {
  const { filters } = useSearch();
  const [mode, setMode] = useState<Mode | undefined>(() => web && typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('interactive') === 'location' ? 'city' : undefined);
  const cityRef = useRef<ComponentRef<typeof Pressable>>(null);
  const areaRef = useRef<ComponentRef<typeof Pressable>>(null);
  const close = () => {
    setMode(undefined);
    if (web) requestAnimationFrame(() => (mode === 'city' ? cityRef : areaRef).current?.focus());
  };
  const open = (next: Mode) => {
    if (!web) Keyboard.dismiss();
    setMode(next);
  };
  const city = filters.city || 'All cities';
  const area = filters.cell ? 'Near me' : filters.area || 'All areas';
  const sizing = inline ? { minHeight: 56, paddingVertical: 0 } : { minHeight: 64, paddingVertical: 8 };
  return <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center' }}>
    <Pressable ref={cityRef} accessibilityRole="button" accessibilityLabel={web ? undefined : 'City ' + city}
      aria-expanded={mode === 'city'}
      accessibilityState={{ expanded: mode === 'city' }} onPress={() => open('city')}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, ...sizing, paddingHorizontal: 8, flexDirection: 'row',
        alignItems: 'center', gap: 7, borderRadius: 10, backgroundColor: pressed ? colors.accentSoft : colors.surface })}>
      <MapPin size={18} color={colors.accent} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <AppText muted variant="caption">City</AppText>
        <AppText variant="small" bold numberOfLines={2}>{city}</AppText>
      </View>
      <ChevronDown size={15} color={colors.muted} />
    </Pressable>
    {!props.cityOnly && <>
      <View style={{ width: 1, height: 36, backgroundColor: colors.border }} />
      <Pressable ref={areaRef} accessibilityRole="button" accessibilityLabel={web ? undefined : 'Locality ' + area}
        aria-expanded={mode === 'area'}
        accessibilityState={{ expanded: mode === 'area' }} onPress={() => open('area')}
        style={({ pressed }) => ({ flex: inline ? 1.2 : 1, minWidth: 0, ...sizing, paddingHorizontal: inline ? 10 : 8, gap: 3,
          justifyContent: 'center', borderRadius: 10, backgroundColor: pressed ? colors.accentSoft : colors.surface })}>
        <AppText muted variant="caption">Locality</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {!filters.area && <Search size={15} color={colors.muted} />}
          <AppText variant="small" bold numberOfLines={2} style={{ flexShrink: 1 }}>{area}</AppText>
        </View>
      </Pressable>
    </>}
    {mode && <LocationSheet {...props} mode={mode} close={close} />}
  </View>;
}

function LocationSheet({ cities, close, onSelect, mode }: Props & { close: () => void; mode: Mode }) {
  const { filters, setFilters, library } = useSearch();
  const choosingCity = mode === 'city';
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [results, setResults] = useState<Awaited<ReturnType<typeof endpoints.locations>>>();
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [suggestion, setSuggestion] = useState<Place>();
  const [notice, setNotice] = useState('');
  const gps = useRef<AbortController | null>(null);
  const query = text.trim();
  useEffect(() => () => gps.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setResults(undefined);
    setAlternatives([]);
    const timer = setTimeout(async () => {
      try {
        if (choosingCity) {
          if (query.length >= 2) {
            const timeout = setTimeout(() => controller.abort(), 6000);
            try {
              const names = await cityNames(query, controller.signal);
              if (!controller.signal.aborted) setAlternatives(names);
            } finally { clearTimeout(timeout); }
          }
          return;
        }
        const data = await endpoints.locations(query, page, controller.signal);
        if (!Array.isArray(data.items) || typeof data.hasMore !== 'boolean' ||
          !data.items.every(item => item && typeof item.city === 'string' && typeof item.area === 'string'
            && Number.isInteger(item.listings))) throw new Error();
        if (controller.signal.aborted) return;
        const items = data.items.filter(item => !filters.city || normalize(item.city) === normalize(filters.city));
        setResults({ ...data, items });
        if (!items.length && query.length >= 3 && page === 1 && web && filters.city) {
          const deadline = setTimeout(() => controller.abort(), 5000);
          try {
            const names = await googleAreaNames(query, filters.city, controller.signal);
            if (!controller.signal.aborted) setAlternatives(names.slice(0, 3));
          } catch {
            // Manual search remains available if Google Places is unavailable.
          } finally {
            clearTimeout(deadline);
          }
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, query ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, page, retry, choosingCity, filters.city]);

  const select = ({ city, area }: Place, remember = true) => {
    setFilters({ city, area, cell: undefined, radius: undefined });
    onSelect?.({ city, area });
    if (remember && city) library.rememberPlace({ city, area });
    close();
  };

  const locate = async () => {
    if (gps.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    gps.current = controller;
    setLocating(true);
    setSuggestion(undefined);
    setNotice('');
    const timer = setTimeout(() => {
      controller.abort();
      setNotice('Location timed out. Try again or search manually.');
      setLocating(false);
      gps.current = null;
    }, 20000);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    try {
      const place = await currentPlace(signal, cities);
      if (signal.aborted) return;
      if ('message' in place) {
        setNotice(place.message);
        return;
      }
      const { city } = place;
      const match = cities.find(entry => normalize(entry.city) === normalize(city));
      const district = place.district?.trim();
      const detected = (match?.city || city).slice(0, 60);
      setSuggestion({ city: detected, area: match && district && district.length <= 80 &&
        normalize(district) !== normalize(city) ? district : '' });
      setText('');
      setPage(1);
      setNotice((web ? 'Near ' : 'Detected ') + [place.district, city].filter(Boolean).join(', ') + '. Confirm your location below.');
    } catch {
      if (!signal.aborted) setNotice('Could not find your location. Try again or search manually.');
    } finally {
      if (gps.current === controller) {
        controller.abort();
        gps.current = null;
        setLocating(false);
      }
    }
  };

  const options = [...new Set([...cities.map(item => item.city), ...popularCities, ...alternatives])]
    .filter(city => normalize(city).includes(normalize(query)));
  const recent = library.places.filter(place => !!place.area && (!filters.city || place.city === filters.city));
  const submit = () => {
    if (!query) return;
    if (choosingCity) {
      const match = options.find(city => normalize(city) === normalize(query));
      select({ city: match ?? query, area: '' });
    } else {
      const match = results?.items.find(item => normalize(item.area) === normalize(query));
      select(match ?? { city: filters.city, area: query });
    }
  };
  const title = choosingCity ? 'Choose city' : filters.city ? 'Areas in ' + filters.city : 'Choose locality';
  return <Modal visible accessibilityLabel={title} transparent={web} onRequestClose={close}>
    <View style={web ? { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.overlay,
      padding: 12 } : { flex: 1 }}>
      {web && <div aria-hidden="true" onClick={close} style={{ position: 'absolute', inset: 0 }} />}
      <SafeAreaView style={[{ backgroundColor: colors.surface }, web ? { width: '100%', maxWidth: 536, flexShrink: 1, maxHeight: '94%', borderRadius: 16, overflow: 'hidden' } : { flex: 1 }]}>
        <ScrollView style={web ? { flexGrow: 0 } : undefined} key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{
          width: '100%', maxWidth: 600, alignSelf: 'center', padding: space.md, gap: 12,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close location picker" onPress={close}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <X color={colors.heading} size={22} />
            </Pressable>
          </View>
          <Field autoFocus={web && page === 1} label={choosingCity ? 'City' : 'Locality'} placeholder={choosingCity ? 'Enter a city name' : 'Search an area or neighbourhood'} returnKeyType="search" onSubmitEditing={submit} value={text} maxLength={choosingCity ? 60 : 80}
            autoComplete="off" autoCorrect={false} onChangeText={value => {
              gps.current?.abort();
              gps.current = null;
              setLocating(false);
              setNotice('');
              setSuggestion(undefined);
              setText(value);
              setPage(1);
            }} />
          {choosingCity ? <>
            <Button label={locating ? 'Finding your location…' : 'Use current location'} variant="secondary"
              loading={locating} onPress={locate} />
            {!!notice && <AppText accessibilityLiveRegion="polite" muted>{notice}</AppText>}
            {suggestion && <Button label={'Use ' + label(suggestion)} onPress={() => select(suggestion)} />}
            <AppText variant="label">{query ? 'Matching cities' : 'Browse cities'}</AppText>
            {!!query && !options.some(city => normalize(city) === normalize(query)) &&
              <Button label={'Check ' + query} variant="secondary" onPress={submit} />}
            {options.slice(0, 12).map(city => <Pressable key={city} accessibilityRole="button"
              accessibilityLabel={'Choose ' + city} onPress={() => select({ city, area: '' })}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48, borderBottomWidth: 1, borderColor: colors.border }}>
              <MapPin size={18} color={city === filters.city ? colors.accent : colors.muted} />
              <AppText bold style={{ flex: 1 }}>{city}</AppText>
              <AppText variant="caption" muted>{isComingSoon(city, cities) ? 'Coming soon' : 'Available'}</AppText>
            </Pressable>)}
            <Chip label="All cities" selected={!filters.city} onPress={() => select({ city: '', area: '' })} />
          </> : <>
          {!query && recent.length > 0 && <>
            <AppText variant="label">Recent locations</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {recent.map(place => <Chip key={label(place)} label={place.area} onPress={() => select(place)} />)}
            </View>
          </>}
          {!!filters.area && <Button variant="ghost" label={'All areas' + (filters.city ? ' in ' + filters.city : '')}
            onPress={() => select({ city: filters.city, area: '' })} />}
          {!!query && !results?.items.some(item => normalize(item.area) === normalize(query)) &&
            <Button label={'Search for “' + query + '”'} onPress={submit} />}
          <AppText variant="label">{query ? 'Matching localities' : 'Popular localities'}</AppText>
          {failed ? <>
            <AppText muted>Could not load localities. You can still enter an area.</AppText>
            <Button label="Retry" variant="secondary" onPress={() => setRetry(value => value + 1)} />
          </> : !results ? <AppText accessibilityLiveRegion="polite">Finding localities…</AppText>
            : !results.items.length ? <View style={{ gap: space.sm }}>
              <AppText muted accessibilityLiveRegion="polite">{query ? 'No matching localities with listings. You can still select this area.' : 'No localities have listings yet.'}</AppText>
              {web && !query && !!filters.city && <AppText variant="caption" muted>Search an area to see Google Maps suggestions.</AppText>}
              {!!alternatives.length && <View style={{ gap: space.sm, padding: space.sm,
                borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {alternatives.map(area => <Chip key={area} label={area} selected={false}
                    onPress={() => select({ city: filters.city, area }, false)} />)}
                </View>
                {web && <div translate="no" style={{ color: colors.muted, fontSize: 12, lineHeight: '16px' }}>Google Maps</div>}
              </View>}
            </View>
            : results.items.map(item => <Pressable key={label(item)} accessibilityRole="button" accessibilityLabel={'Search ' + label(item)}
              onPress={() => select(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12,
                minHeight: 54, borderBottomWidth: 1, borderColor: colors.border }}>
              <MapPin color={colors.muted} size={18} />
              <View style={{ flex: 1 }}>
                <AppText bold>{item.area}</AppText>
                <AppText variant="caption" muted>{item.city}</AppText>
              </View>
              <AppText muted>{item.listings} {item.listings === 1 ? 'PG' : 'PGs'}</AppText>
            </Pressable>)}
          {page > 1 && <Button label="Previous locations" variant="secondary" onPress={() => setPage(page - 1)} />}
          {results?.hasMore && <Button label="More locations" variant="secondary" onPress={() => setPage(page + 1)} />}
          </>}
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
