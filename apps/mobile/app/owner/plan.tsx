import { useRouter } from 'expo-router';
import { useQuery } from '../../src/hooks';
import { endpoints } from '../../src/api';
import { workspace } from '../../src/portal';
import { Check } from '../../src/icons';
import { Status } from '../../src/owner/OwnerDesk';
import { inr } from '../../src/format';
import { colors, space } from '../../src/theme';
import { AppText, Badge, Button, Card, ErrorState, LoadingList, Notice, Screen } from '../../src/ui';
import { useAuth } from '../../src/auth';
import { View } from 'react-native';

export default function OwnerPlanScreen() {
  const { user, ready } = useAuth();
  const router = useRouter();

  const { data, loading, error, reload } = useQuery(
    (signal) => {
      if (user?.role !== 'owner') return Promise.resolve(null);
      return endpoints.plans(signal);
    },
    [user?.id],
  );

  if (!ready) {
    return (
      <Screen title="Owner plans" back>
        <LoadingList layout="rows" label="Loading plans" rows={3} />
      </Screen>
    );
  }

  if (user?.role !== 'owner') {
    return (
      <Screen title="Owner plans" back>
        <Notice tone="info" title="Sign in as an owner">
          Plans are for PG owners. Sign in with an owner account to see what each plan includes.
        </Notice>
        <Button
          label="Owner sign in"
          onPress={() => router.push('/auth/sign-in?next=%2Fowner%2Fplan')}
        />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen title="Owner plans" back>
        <LoadingList layout="rows" label="Loading plans" rows={3} />
      </Screen>
    );
  }

  if (error || !data) {
    return (
      <Screen title="Owner plans" back>
        <ErrorState title="Plans did not load" message={error ?? 'Try again'} onRetry={reload} />
      </Screen>
    );
  }

  if (workspace) return (
    <Screen wide testID="owner-plan-screen">
      <div><h1>Owner plans</h1><p className="op-sub">Compare monthly prices and what each plan includes.</p></div>
      <div className="op-plans">
        {data.items.map(plan => {
          const active = !data.paymentsEnabled && plan.code === 'listed';
          return <section key={plan.code} className={'op-panel op-box' + (active ? ' op-current' : '')}>
            <div className="op-heading"><h2>{plan.name}</h2>
              {active && <Status label="Current plan" tone="approved" />}
            </div>
            <div className="op-price">{!plan.priceInr ? 'Free' : <>{inr(plan.priceInr)} <small>/ {plan.billingPeriod}</small></>}</div>
            <p>{plan.summary}</p>
            <ul>{plan.entitlements.map(item => <li key={item}><Check color={colors.accent} size={17} />{item}</li>)}</ul>
          </section>;
        })}
      </div>
      <div className="op-panel op-box op-heading">
        <div className="op-grow"><h2>Interested in another plan?</h2>
          <p>{data.paymentsEnabled ? data.notice : 'Online payments are currently unavailable. Contact support to discuss your options.'}</p></div>
        <button className="op-btn" onClick={() => router.push('/support')}>Contact support</button>
      </div>
    </Screen>
  );

  return (
    <Screen title="Owner plans" back testID="owner-plan-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <AppText variant="eyebrow">For owners</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Plans.
        </AppText>
        <AppText muted>{data.notice}</AppText>
      </View>

      {!data.paymentsEnabled ? (
        <Notice tone="info" title="Payments are not active yet">
          Online payment and automatic plan activation are switched off in this release. Every account
          currently runs on the free Listed plan. To change plan, contact support from the Help screen.
        </Notice>
      ) : null}

      <View style={{ gap: space.sm }}>
        {data.items.map((plan) => (
          <Card key={plan.code} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText bold>{plan.name}</AppText>
                <AppText muted style={{ fontSize: 13 }}>
                  billed {plan.billingPeriod}ly
                </AppText>
              </View>
              <AppText variant="display" style={{ fontSize: 20, lineHeight: 26 }}>
                {plan.priceInr === 0 ? 'Free' : `${inr(plan.priceInr)}/mo`}
              </AppText>
            </View>
            <AppText style={{ fontSize: 14 }}>{plan.summary}</AppText>
            <View style={{ gap: 2 }}>
              {plan.entitlements.map((entitlement) => (
                <AppText key={entitlement} muted style={{ fontSize: 13.5 }}>
                  · {entitlement}
                </AppText>
              ))}
            </View>
            {!plan.isPurchasable ? <Badge label="Unavailable for purchase" tone="neutral" /> : null}
          </Card>
        ))}
      </View>

      <Button label="Back to dashboard" variant="ghost" onPress={() => router.replace('/owner')} />
      <View style={{ height: space.sm }} />
    </Screen>
  );
}
