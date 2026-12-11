import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { ListingCard } from '../../src/ListingCard';
import { colors, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  LoadingList,
  Notice,
  Screen,
} from '../../src/ui';

function SavedContent() {
  const router = useRouter();
  const { wide } = useLayoutWidth();
  const { user, token, ready } = useAuth();
  const [removed, setRemoved] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, error, reload } = useQuery(
    (signal) => (token ? endpoints.shortlist(token, signal) : Promise.resolve({ items: [] })),
    [token, ready],
  );

  const items = (data?.items ?? []).filter((item) => !removed.includes(item.id));

  const remove = async (id: string) => {
    if (!token) return;
    setBusyId(id);
    setNotice(null);
    try {
      await endpoints.unsave(token, id);
      setRemoved((current) => [...current, id]);
      setNotice('Removed from your shortlist.');
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  if (!ready) {
    return (
      <Screen title="Saved">
        <LoadingList rows={2} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Saved" testID="saved-screen">
        <View style={{ gap: 6, paddingTop: space.xs }}>
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Keep the rooms you like.
          </AppText>
          <AppText muted>
            Sign in to save PGs and pick up where you left off, on any device.
          </AppText>
        </View>
        <Notice tone="info" title="Sign in required">
          Your shortlist is stored on your account, not only on this phone.
        </Notice>
        <Button label="Sign in to see saved PGs" onPress={() => router.push(signInPath('/saved') as never)} />
        <Button label="Create an account" variant="secondary" onPress={() => router.push('/auth/sign-up?next=%2Fsaved' as never)} />
      </Screen>
    );
  }

  return (
    <Screen title="Saved" testID="saved-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Your shortlist.
        </AppText>
        <AppText muted>
          {loading ? 'Loading your saved PGs…' : `${items.length} saved PG${items.length === 1 ? '' : 's'}`}
        </AppText>
      </View>

      {notice ? <Notice tone="info">{notice}</Notice> : null}
      {loading ? <LoadingList rows={2} /> : null}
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
                footer={
                  <Button
                    label={busyId === listing.id ? 'Removing…' : 'Remove from saved'}
                    variant="secondary"
                    size="small"
                    loading={busyId === listing.id}
                    onPress={() => remove(listing.id)}
                    accessibilityHint={`Removes ${listing.title} from your shortlist`}
                  />
                }
              />
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ height: 8 }} />
      <AppText muted style={{ fontSize: 12.5, color: colors.muted }}>
        Saved PGs stay on your account. If an owner archives a listing, it stops appearing here and
        in search.
      </AppText>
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
