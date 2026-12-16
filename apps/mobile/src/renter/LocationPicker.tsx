import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { currentPlace } from './current-place';
import { normalizeCity as normalize, type City } from './places';
import { endpoints } from '../api';
import { ChevronDown, MapPin, X } from '../icons';
import { useSearch } from '../search-state';
import { colors, space } from '../theme';
import { AppText, Button, Chip, Field } from '../ui';

type Place = { city: string; area: string };
type Props = { cities: City[]; onSelect?: (place: Place) => void; heading?: TextStyle };
const web = Platform.OS === 'web';
const label = ({ city, area }: Place) => [area, city].filter(Boolean).join(', ') || 'All cities';

export function LocationPicker({ cities, onSelect, heading }: Props) {
  const [open, setOpen] = useState(false);
  const { filters } = useSearch();
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const close = () => {
    setOpen(false);
    if (web) requestAnimationFrame(() => trigger.current?.focus());
  };
  return <>
    <Pressable ref={trigger} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={'Change location, ' + label(filters)}
      onPress={() => { if (!web) Keyboard.dismiss(); setOpen(true); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, maxWidth: '100%', alignSelf: 'flex-start' }}>
      {!heading && <MapPin size={22} color={colors.accent} />}
      <AppText variant={heading ? 'display' : 'subtitle'} accent={!!heading} bold numberOfLines={2}
        style={[{ flexShrink: 1 }, heading]}>{heading ? filters.city || 'all cities' : label(filters)}</AppText>
      <ChevronDown size={heading ? 24 : 18} color={heading ? colors.accent : colors.heading} />
    </Pressable>
    {open && <LocationSheet cities={cities} onSelect={onSelect} close={close} />}
  </>;
}

function LocationSheet({ cities, close, onSelect }: Props & { close: () => void }) {
  const { filters, setFilters, library } = useSearch();
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [results, setResults] = useState<Awaited<ReturnType<typeof endpoints.locations>>>();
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
    const timer = setTimeout(async () => {
      try {
        const data = await endpoints.locations(query, page, controller.signal);
        if (!Array.isArray(data.items) || typeof data.hasMore !== 'boolean' ||
          !data.items.every(item => item && typeof item.city === 'string' && typeof item.area === 'string'
            && Number.isInteger(item.listings))) throw new Error();
        if (!controller.signal.aborted) setResults(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, query ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, page, retry]);

  const select = ({ city, area }: Place) => {
    setFilters({ city, area });
    onSelect?.({ city, area });
    if (city) library.rememberPlace({ city, area });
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
      if (match && district && district.length <= 80 && normalize(district) !== normalize(city)) {
        setSuggestion({ city: match.city, area: district });
      }
      setText((match?.city || city).slice(0, 80));
      setPage(1);
      setNotice((web ? 'Near ' : 'Detected ') + [place.district, city].filter(Boolean).join(', ') + '. Choose a city or locality below.');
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

  const confirmedArea = web && suggestion
    ? results?.items.find(item => item.city === suggestion.city && normalize(item.area) === normalize(suggestion.area))
    : suggestion;
  const options = cities.filter(({ city }) => normalize(city).includes(normalize(query)));
  return <Modal visible accessibilityLabel="Choose location" transparent={web} onRequestClose={close}>
    <View style={web ? { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.overlay,
      padding: 12 } : { flex: 1 }}>
      {web && <div aria-hidden="true" onClick={close} style={{ position: 'absolute', inset: 0 }} />}
      <SafeAreaView style={[{ backgroundColor: colors.surface }, web ? { width: '100%', maxWidth: 536, flexShrink: 1, maxHeight: '94%', borderRadius: 16, overflow: 'hidden' } : { flex: 1 }]}>
        <ScrollView style={web ? { flexGrow: 0 } : undefined} key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{
          width: '100%', maxWidth: 600, alignSelf: 'center', padding: space.md, gap: 12,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>Choose location</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close location picker" onPress={close}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <X color={colors.heading} size={22} />
            </Pressable>
          </View>
          <Field autoFocus={web && page === 1} label="City or locality" placeholder="Search locations" value={text} maxLength={80}
            autoComplete="off" autoCorrect={false} onChangeText={value => {
              gps.current?.abort();
              gps.current = null;
              setLocating(false);
              setNotice('');
              setSuggestion(undefined);
              setText(value);
              setPage(1);
            }} />
          <Button label={locating ? 'Finding your location…' : 'Use current location'} variant="secondary"
            loading={locating} onPress={locate} />
          {!!notice && <AppText accessibilityLiveRegion="polite" muted>{notice}</AppText>}
          {confirmedArea && <Button label={'Use ' + label(confirmedArea)} onPress={() => select(confirmedArea)} />}
          {!query && library.places.length > 0 && <>
            <AppText variant="label">Recent locations</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {library.places.map(place => <Chip key={label(place)} label={label(place)} onPress={() => select(place)} />)}
            </View>
          </>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="All cities" selected={!filters.city && !filters.area} onPress={() => select({ city: '', area: '' })} />
            {options.slice(0, 12).map(({ city }) => <Chip key={city} label={city}
              selected={filters.city === city && !filters.area} onPress={() => select({ city, area: '' })} />)}
          </View>
          <AppText variant="label">{query ? 'Matching localities' : 'Popular localities'}</AppText>
          {failed ? <>
            <AppText muted>Could not load localities. You can still choose a city.</AppText>
            <Button label="Retry" variant="secondary" onPress={() => setRetry(value => value + 1)} />
          </> : !results ? <AppText accessibilityLiveRegion="polite">Finding localities…</AppText>
            : !results.items.length ? <View style={{ gap: space.sm }}>
              <AppText muted accessibilityLiveRegion="polite">
                {query ? 'No matching localities for “' + query + '”. Check the spelling or browse a wider area.' : 'No localities have listings yet.'}
              </AppText>
              {!!query && !!filters.city && !options.some(option => option.city === filters.city) &&
                <Button label={'Browse all of ' + filters.city} onPress={() => select({ city: filters.city, area: '' })} />}
              {!!query && <Button variant="secondary" label="Search this area across cities"
                onPress={() => select({ city: '', area: query })} />}
            </View>
            : results.items.map(item => <Pressable key={label(item)} accessibilityRole="button"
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
          {web && <AppText variant="caption" muted>Approximate location data from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>), filtered for India.</AppText>}
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
