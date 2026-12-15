import { useRouter } from 'expo-router';
import type { Notification } from '@findnearpg/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { endpoints, errorMessage } from '../src/api';
import { useAuth, signInPath } from '../src/auth';
import { audience, portal } from '../src/portal';
import { Blank, Choices, Status } from '../src/owner/OwnerDesk';
import { longDate } from '../src/format';
import { useQuery } from '../src/hooks';
import { useNotifications } from '../src/notifications';
import { PushSettings } from '../src/PushSettings';
import { colors, radii, space } from '../src/theme';
import { AppText, Badge, Button, EmptyState, ErrorState, LoadingList, Notice, Screen } from '../src/ui';

function kindLabel(kind: string): string {
  return kind.replace(/_/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}

function targetFor(notification: Notification, owner: boolean): string | null {
  if (!notification.entityId) return null;
  if (notification.entityType === 'property' || notification.entityType === 'listing') {
    if (owner) return `/owner/listing/${notification.entityId}`;
    return `/listing/${notification.entityId}`;
  }
  if (audience === 'owner') {
    if (notification.entityType === 'booking') return '/owner?view=visits';
    if (notification.entityType === 'owner' || notification.entityType === 'owner_profile') return '/owner/verification';
  }
  if (notification.entityType === 'booking') return owner ? '/owner' : '/bookings';
  if (notification.entityType === 'owner') return '/owner';
  return null;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { user, token, ready } = useAuth();
  const { refresh } = useNotifications();
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, error, reload } = useQuery(
    (signal) =>
      token
        ? endpoints.notifications(token, signal)
        : Promise.resolve({ items: [] as Notification[], unread: 0 }),
    [token, ready],
  );

  const markRead = async (notification: Notification) => {
    if (!token || notification.readAt) return;
    setNotice(null);
    setBusyId(notification.id);
    try {
      await endpoints.markNotificationRead(token, notification.id);
      reload();
      void refresh();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  const readAll = async () => {
    if (!token) return;
    setBusyId('all');
    setNotice(null);
    try {
      await endpoints.readAllNotifications(token);
      setNotice('All notifications marked as read.');
      reload();
      void refresh();
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  if (!ready) {
    return (
      <Screen title="Notifications" back>
        <LoadingList layout="rows" label="Loading notifications" rows={1} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Notifications" back>
        <Notice tone="info">Sign in to see updates about your listings and visits.</Notice>
        <Button label="Sign in" onPress={() => router.push(signInPath('/notifications') as never)} />
      </Screen>
    );
  }

  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;

  if (portal === 'owner') {
    const visible = items.filter(item => filter === 'all' || !item.readAt);
    return <Screen testID="notifications-screen">
      <div className="op-heading">
        <div><h1>Notifications</h1><p className="op-sub">Updates about your listings, verification and visits.</p></div>
        {unread > 0 && <button className="op-btn secondary" disabled={!!busyId} onClick={readAll}>Mark all as read</button>}
      </div>
      {notice && <Notice tone="info">{notice}</Notice>}
      <section className="op-panel">
        <div className="op-filter"><Choices label="Filter notifications" value={filter} onChange={setFilter}
          options={[['all', 'All (' + items.length + ')'], ['unread', 'Unread (' + unread + ')']]} /></div>
        {loading ? <LoadingList layout="rows" label="Loading notifications" rows={2} /> : error ?
          <ErrorState title="Notifications did not load" message={error} onRetry={reload} /> :
          !visible.length ? <Blank title={filter === 'all' ? 'No updates yet' : 'You’re all caught up'}
            hint="New requests and review decisions will appear here." /> :
          visible.map(item => {
            const target = targetFor(item, true);
            return <article key={item.id} className={'op-message' + (item.readAt ? '' : ' unread')}>
              <div className="op-heading"><strong>{item.title}</strong>
                {!item.readAt && <Status tone="approved" label="New" />}</div>
              <small>{kindLabel(item.kind)} · {longDate(item.createdAt)}</small>
              <p>{item.body}</p>
              {(target || !item.readAt) && <div className="op-actions">
                {target && <button className="op-link" onClick={() => router.push(target as never)}>
                  {item.entityType === 'booking' ? 'View requests' : target === '/owner/verification' ? 'View verification' : 'View listing'}
                </button>}
                {!item.readAt && <button className="op-link" disabled={!!busyId} onClick={() => markRead(item)}>Mark as read</button>}
              </div>}
            </article>;
          })}
      </section>
    </Screen>;
  }

  return (
    <Screen title="Notifications" back testID="notifications-screen">
      <PushSettings />
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 36 }}>
          Updates.
        </AppText>
        <AppText muted>
          {loading
            ? 'Loading notifications…'
            : unread > 0
              ? `${unread} unread of ${items.length}`
              : `${items.length} notification${items.length === 1 ? '' : 's'}, all read`}
        </AppText>
      </View>

      {notice ? <Notice tone="info">{notice}</Notice> : null}
      {items.length > 0 && unread > 0 ? (
        <Button label="Mark all as read" variant="secondary" size="small" onPress={readAll} />
      ) : null}

      {loading ? <LoadingList layout="rows" label="Loading notifications" rows={1} /> : null}
      {!loading && error ? (
        <ErrorState title="Notifications did not load" message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No updates yet"
          body="Moderation decisions, visit requests and new reviews appear here."
        />
      ) : null}

      {!loading && !error
        ? items.map((notification) => {
            const target = targetFor(notification, user.role === 'owner');
            const unreadItem = !notification.readAt;
            return (
              <View
                key={notification.id}
                style={{
                  borderWidth: 1,
                  borderColor: unreadItem ? colors.accent : colors.border,
                  backgroundColor: unreadItem ? colors.accentSoft : colors.surface,
                  borderRadius: radii.md,
                  padding: space.md,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText bold style={{ fontSize: 15.5 }}>
                      {notification.title}
                    </AppText>
                    <AppText muted style={{ fontSize: 13 }}>
                      {kindLabel(notification.kind)} · {longDate(notification.createdAt)}
                    </AppText>
                  </View>
                  <Badge label={unreadItem ? 'New' : 'Read'} tone={unreadItem ? 'accent' : 'neutral'} />
                </View>
                <AppText style={{ fontSize: 14 }}>{notification.body}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {target ? (
                    <Button
                      label="Open"
                      size="small"
                      variant="secondary"
                      onPress={async () => {
                        await markRead(notification);
                        router.push(target as never);
                      }}
                    />
                  ) : null}
                  {unreadItem ? (
                    <Button
                      label={busyId === notification.id ? 'Marking…' : 'Mark read'}
                      size="small"
                      variant="ghost"
                      loading={busyId === notification.id}
                      onPress={() => markRead(notification)}
                    />
                  ) : null}
                </View>
              </View>
            );
          })
        : null}

      <Pressable accessibilityRole="text" style={{ paddingTop: space.sm }}>
        <AppText muted style={{ fontSize: 12.5 }}>
          Notifications stay in the app and are never sent by SMS. Owner contact details remain private
          until verification is approved.
        </AppText>
      </Pressable>
      <View style={{ height: 8 }} />
    </Screen>
  );
}
