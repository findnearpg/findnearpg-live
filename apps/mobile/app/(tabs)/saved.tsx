import { CompareSaved } from '../../src/renter/Browsing';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { useQuery } from '../../src/hooks';
import { ListingGrid } from '../../src/ListingCard';
import { colors, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import { nativeRole } from '../../src/portal';
import { GuestPrompt } from '../../src/renter/GuestPrompt';
import { DEFAULT_FILTERS, useSearch } from '../../src/search-state';
import { AppText, Button, EmptyState, ErrorState, LoadingList, Notice, Screen } from '../../src/ui';

function SavedContent() {
  const mobile = nativeRole === 'tenant';
  const router = useRouter();
  const { setFilters } = useSearch();

  const { user, token, ready } = useAuth();
  const [removed, setRemoved] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, error, reload } = useQuery(
    (signal) => (token ? endpoints.shortlist(token, signal) : Promise.resolve({ items: [] })),
    [token, ready],
  );

  const items = (data?.items ?? []).filter((item) => !removed.includes(item.id));
  const single = items.length === 1 ? items[0] : undefined;

  if (!ready) {
    return (
      <Screen title="Saved">
        <LoadingList layout="listing" label="Loading saved PGs" rows={2} />
      </Screen>
    );
  }

  if (!user) {
    if (mobile) return <Screen title="Saved PGs" testID="saved-screen"><GuestPrompt page="/saved" /></Screen>;
    return (
      <Screen title="Saved" testID="saved-screen">
        <View style={{ gap: 6, paddingTop: space.xs }}>
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Keep the rooms you like.
          </AppText>
          <AppText muted>Sign in to save PGs and pick up where you left off, on any device.</AppText>
        </View>
        <Notice tone="info" title="Sign in required">
          Your shortlist is stored on your account, not only on this phone.
        </Notice>
        <Button
          label="Sign in to see saved PGs"
          onPress={() => router.push(signInPath('/saved') as never)}
        />
        <Button
          label="Create an account"
          variant="secondary"
          onPress={() => router.push('/auth/sign-up?next=%2Fsaved' as never)}
        />
      </Screen>
    );
  }

  return (
    <Screen wide title={mobile ? 'Saved PGs' : 'Saved'} testID="saved-screen"
      onRefresh={reload} refreshing={loading && !!data}>
      {!mobile && <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Your shortlist.
        </AppText>
        <AppText muted>
          {loading
            ? 'Loading your saved PGs…'
            : `${items.length} saved PG${items.length === 1 ? '' : 's'}`}
        </AppText>
      </View>}
      {!loading && !error && items.length >= 2 && <CompareSaved items={items} />}
      {notice ? <Notice tone="info">{notice}</Notice> : null}
      {loading ? <LoadingList layout={mobile ? 'rows' : 'listing'} label="Loading saved PGs" rows={2} /> : null}
      {!loading && error ? (
        <ErrorState title="Saved PGs did not load" message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          body="Open a PG and tap Save this PG. It will wait here while you compare rent, meals and sharing."
          actionLabel="Search PGs"
          onAction={() => router.push('/(tabs)/search')}
        />
      ) : null}
      {!loading && !error && items.length > 0 ? (
        <ListingGrid
          items={items}
          shortlist
          onRemove={(id) => {
            if (mobile) reload();
            else setRemoved((prev) => [...prev, id]);
            setNotice('Removed from your shortlist.');
          }}
        />
      ) : null}
      {mobile && !loading && !error && items.length > 0 && (
        <View style={{ gap: space.sm }}>
          {single && <Button label="View rooms and rent"
            onPress={() => router.push('/listing/' + single.id)} />}
          <Button variant="secondary" label={single ? 'Explore more in ' + single.city : 'Explore more PGs'}
            onPress={() => {
              if (single) setFilters({ ...DEFAULT_FILTERS, city: single.city });
              router.navigate('/search');
            }} />
        </View>
      )}
      {!mobile && <View style={{ height: 8 }} />}
      {(!mobile || items.length > 0) && <AppText muted style={{ fontSize: 12.5, color: colors.muted }}>
        Saved PGs stay on your account. If an owner archives a listing, it stops appearing here and in
        search.
      </AppText>}
    </Screen>
  );
}

export default function SavedScreen() {
  return (
    <TabGate>
      <SavedContent />
    </TabGate>
  );
}
