import Clock from 'lucide-react-native/icons/clock';
import apps from '../store-apps.json';
import { Building2, House } from './icons';
import { Platform } from 'react-native';

type App = keyof typeof apps;

function storeOptions(app: App) {
  const { packageId, googlePlayPublished, appStoreId } = apps[app];
  const iosPublished = /^[1-9]\d*$/.test(appStoreId);
  return [
    {
      platform: 'Android', store: 'Google Play', icon: '/assets/stores/google-play.svg',
      published: googlePlayPublished,
      url: googlePlayPublished ? 'https://play.google.com/store/apps/details?id=' + packageId
        : null,
    },
    {
      platform: 'iOS', store: 'App Store', icon: '/assets/stores/app-store.svg',
      published: iosPublished,
      url: iosPublished ? 'https://apps.apple.com/app/id' + appStoreId
        : null,
    },
  ];
}

function availability(app: App) {
  const missingStores = storeOptions(app).filter(store => !store.published);
  const [first, second] = missingStores;
  if (second) return 'Downloads coming soon';
  return first ? first.platform + ' download coming soon' : null;
}

function StoreLinks({ app }: { app: App }) {
  return (
    <div className="store-buttons">
      {storeOptions(app).map(({ platform, store, icon, url, published }) => {
        const content = (
          <>
            <img src={icon} alt="" width={28} height={28} />
            <span>
              <span className="store-platform">{platform}</span>
              {store}
              {!published && <span className="store-availability">Coming soon</span>}
            </span>
          </>
        );
        const label = platform + ' ' + store + ' — ' + apps[app].name;

        return published && url ? (
          <a key={platform} className="store-option" href={url} target="_blank" rel="noopener noreferrer"
            aria-label={label + ' (opens in a new tab)'}>
            {content}
          </a>
        ) : (
          <span key={platform} className="store-option is-unavailable" aria-disabled="true"
            aria-label={label + ' coming soon'}>
            {content}
          </span>
        );
      })}
    </div>
  );
}

export function MobileApps() {
  if (Platform.OS !== 'web') return null;
  const status = { renter: availability('renter'), owner: availability('owner') };
  const sharedStatus = status.renter === status.owner ? status.renter : null;

  return (
    <section id="mobile-apps" className="mobile-apps" tabIndex={-1} aria-labelledby="apps-title">
      <div className="apps-heading">
        <h2 id="apps-title">FindNearPG on Android and iOS</h2>
        {sharedStatus && <span className="apps-status"><Clock size={16} aria-hidden />{sharedStatus}</span>}
      </div>
      <div className="apps-grid">
        {(['renter', 'owner'] as const).map(app => {
          const renter = app === 'renter';
          const Icon = renter ? House : Building2;
          return (
            <article key={app} className={'app-card app-' + app}>
              <div className="app-role">
                <Icon size={17} aria-hidden />
                {renter ? 'For renters' : 'For owners'}
              </div>
              <h3>{apps[app].name}</h3>
              <p>{renter ? 'Compare rooms, save favourites and request a visit.'
                : 'Manage listings, available beds and visit requests.'}</p>
              <StoreLinks app={app} />
              {status.renter !== status.owner && (
                <span className="app-note">{status[app] ?? 'Available on Android and iOS'}</span>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
