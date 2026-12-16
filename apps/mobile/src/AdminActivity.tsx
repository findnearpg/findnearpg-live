import { useRef, useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage } from './api';
import { useQuery } from './hooks';
import { space } from './theme';
import { AppText, Button, Card, EmptyState, ErrorState, LoadingList, Notice } from './ui';

type Kind = 'reviews' | 'sessions';
type Activity = { id: string; createdAt: string } & (
  | { kind: 'review'; status: 'published' | 'hidden'; rating: number; body: string; title: string }
  | { kind: 'session'; role: 'owner' | 'tenant'; fullName: string }
);
type Decision =
  | { action: 'revoke'; reason: 'security concern' | 'account request' }
  | { action: 'hide'; reason: 'spam or abuse' | 'privacy concern' }
  | { action: 'restore'; reason: 'moderation reviewed' };

function options(item: Activity): Decision[] {
  if (item.kind === 'session') return [
    { action: 'revoke', reason: 'account request' }, { action: 'revoke', reason: 'security concern' },
  ];
  if (item.status === 'hidden') return [{ action: 'restore', reason: 'moderation reviewed' }];
  return [{ action: 'hide', reason: 'privacy concern' }, { action: 'hide', reason: 'spam or abuse' }];
}

export function AdminActivity({ token, kind, onChange }: {
  token: string; kind: Kind; onChange: (message: string) => void;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [failure, setFailure] = useState('');
  const { data, loading, error, reload } = useQuery(async signal => {
    const params = new URLSearchParams({ kind });
    if (cursor) params.set('cursor', cursor);
    const page = await api<{ items: Activity[]; nextCursor: string | null }>(
      '/admin/activity?' + params, { token, signal });
    if (!Array.isArray(page.items) || page.items.some(row => !row?.id ||
      row.kind !== (kind === 'reviews' ? 'review' : 'session'))) {
      throw new Error('Unable to read activity. Refresh the list.');
    }
    return page;
  }, [token, cursor, kind]);

  async function decide(id: string, decision: Decision) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFailure('');
    try {
      const result = await api<{ ok: boolean }>('/admin/activity/' + encodeURIComponent(id), {
        token, method: 'POST', body: decision,
      });
      if (!result.ok) throw new Error('Check the decision history before trying again.');
      onChange(decision.action === 'revoke' ? 'Session ended.' :
        decision.action === 'hide' ? 'Review hidden from public listings.' : 'Review published again.');
    } catch (caught) {
      setFailure(errorMessage(caught));
      reload();
    } finally {
      setSelected(null);
      setSaving(false);
      inFlight.current = false;
    }
  }

  if (loading) return <LoadingList label="Loading account activity" layout="summary" rows={2} />;
  if (error || !data) return <ErrorState title="Could not load activity" message={error || 'Please refresh.'} onRetry={reload} />;
  return (
    <View style={{ gap: space.sm }}>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      {kind === 'sessions' && <AppText muted>Confirm the account and sign-in time before ending one session. The user can sign in again.</AppText>}
      {data.items.length === 0 && <EmptyState title={kind === 'sessions' ? 'No active renter or owner sessions' : 'No reviews here'}
        body="Refresh to check for recent changes." />}
      {data.items.map(item => {
        const action = item.kind === 'session' ? 'End session' : item.status === 'hidden' ? 'Restore review' : 'Hide review';
        return (
          <Card key={item.id} style={{ gap: space.sm }}>
            <AppText bold>{item.kind === 'session' ? item.fullName + ' · ' + (item.role === 'tenant' ? 'Renter' : 'Owner') : item.title}</AppText>
            <AppText muted>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}</AppText>
            {item.kind === 'review' && <AppText>{item.rating}/5 · {item.status}{item.body ? ' · ' + item.body : ''}</AppText>}
            {selected === item.id ? <>
              <AppText bold>{action}? Select the reason to confirm. This decision will be logged.</AppText>
              {options(item).map(choice => <Button key={choice.reason} label={'Confirm ' + choice.reason}
                disabled={saving} onPress={() => void decide(item.id, choice)} />)}
              <Button label="Cancel" variant="ghost" disabled={saving} onPress={() => setSelected(null)} />
            </> : <Button label={action} variant="secondary" disabled={saving} onPress={() => setSelected(item.id)} />}
          </Card>
        );
      })}
      <Button label="Refresh activity" variant="ghost" disabled={saving} onPress={() => { setSelected(null); reload(); }} />
      {data.nextCursor && <Button label="Older activity" variant="secondary" disabled={saving}
        onPress={() => { setSelected(null); setCursor(data.nextCursor); }} />}
      {cursor && <Button label="Most recent activity" variant="secondary" disabled={saving}
        onPress={() => { setSelected(null); setCursor(null); }} />}
    </View>
  );
}
