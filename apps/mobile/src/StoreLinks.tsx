import Smartphone from 'lucide-react-native/icons/smartphone';
import apps from '../store-apps.json';
import { Building2, Clock, House } from './icons';
import { portal } from './portal';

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

function StoreLinks({ app, showUpcoming = false }: { app: App; showUpcoming?: boolean }) {
  const options = storeOptions(app).filter(store => showUpcoming || store.published);
  if (!options.length) return null;
  return (
    <div className="store-buttons">
      {options.map(({ platform, store, icon, url }) => {
        const content = (
          <>
            <img src={icon} alt="" width={28} height={28} />
            <span>
              <span className="store-platform">{platform}</span>
              {store}
              {!url && <span className="store-availability">Coming soon</span>}
            </span>
          </>
        );
        const label = platform + ' ' + store + ' — ' + apps[app].name;

        return url ? (
          <a key={platform} className="store-option" href={url} target="_blank" rel="noopener noreferrer"
            aria-label={label + ' (opens in a new tab)'}>
            {content}
          </a>
        ) : (
          <span key={platform} className="store-option is-unavailable" aria-disabled="true">
            {content}
          </span>
        );
      })}
    </div>
  );
}

export function MobileApps() {
  if (portal !== 'tenant') return null;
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
              <StoreLinks app={app} showUpcoming />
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

export function PortalAppLinks() {
  if (portal !== 'owner' && portal !== 'tenant') return null;
  const app = portal === 'owner' ? 'owner' : 'renter';
  const status = availability(app);
  return (
    <div className="portal-apps">
      <div className="app-label">
        <Smartphone size={18} aria-hidden />
        {apps[app].name}
      </div>
      <StoreLinks app={app} />
      {status && <span className="app-note">{status}</span>}
    </div>
  );
}
