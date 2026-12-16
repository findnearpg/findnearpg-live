import AsyncStorage from '@react-native-async-storage/async-storage';
import { searchParamsSchema } from '@findnearpg/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { audience } from '../portal';
import type { SearchFilters } from '../search-state';

type Place = Pick<SearchFilters, 'city' | 'area'>;
type Viewed = { id: string; title: string; area: string };
type Bookmark = { query: string; filters: SearchFilters };
const limit = 8;

function decode(query: unknown): Bookmark[] {
  if (typeof query !== 'string' || query.length > 2400) return [];
  const parsed = searchParamsSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!parsed.success) return [];
  const p = parsed.data;
  return [{ query, filters: {
    cell: p.cell, radius: p.cell ? p.radius ?? 3 : undefined,
    city: p.city ?? '', area: p.area ?? '', gender: p.gender ?? 'any',
    food: p.food ?? null, amenities: p.amenities ?? [], available: p.available === '1',
    sharing: p.sharing ?? null, maxRent: p.maxRent ?? null, sort: p.sort,
  } }];
}

export function useLibrary() {
  const { user, ready } = useAuth();
  const key = ready && audience === 'tenant' ? 'pg.search.v1.' + (user?.id ?? 'guest') : '';
  const [state, setState] = useState<{ key: string; saved: Bookmark[]; viewed: Viewed[] }>({
    key: '', saved: [], viewed: [],
  });
  const [recent, setRecent] = useState<{ key: string; places: Place[] }>({ key: '', places: [] });
  const rememberPlace = (place: Place) => {
    setRecent(previous => ({ key, places: [place, ...(previous.key === key ? previous.places : [])
      .filter(item => item.city !== place.city || item.area !== place.area)].slice(0, 4) }));
  };
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailure('');
    setState({ key: '', saved: [], viewed: [] });
    if (!key) return;
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const entries: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(entries)) throw new Error();
      setState({ key, saved: entries.slice(0, limit).flatMap(decode), viewed: [] });
    }).catch(() => {
      if (active) setFailure('Could not read searches on this device.');
    });
    return () => { active = false; };
  }, [key, retry]);
  const loaded = !!key && state.key === key;
  const remember = useCallback((item: Viewed) => {
    if (!loaded) return;
    setState(prev => prev.key === key ? { ...prev, viewed: [
      item, ...prev.viewed.filter(entry => entry.id !== item.id),
    ].slice(0, limit) } : prev);
  }, [loaded, key]);
  const toggle = async (query: string) => {
    if (!loaded || writing.current) return;
    const remaining = state.saved.filter(item => item.query !== query);
    const next = remaining.length === state.saved.length ? [...decode(query), ...remaining] : remaining;
    if (next.length > limit) {
      setFailure('Remove a saved search before adding another. You can keep eight on this device.');
      return;
    }
    writing.current = true;
    setBusy(true);
    setFailure('');
    try {
      await AsyncStorage.setItem(key, JSON.stringify(next.map(item => item.query)));
      setState(prev => prev.key === key ? { ...prev, saved: next } : prev);
    } catch {
      setFailure('Could not update saved searches. Please try again.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return { places: key && recent.key === key ? recent.places : [], rememberPlace,
    saved: loaded ? state.saved : [], viewed: loaded ? state.viewed : [],
    remember, toggle, failure, loaded, busy, retry: () => setRetry(n => n + 1),
    clear: () => setState(prev => ({ ...prev, viewed: [] })) };
}

