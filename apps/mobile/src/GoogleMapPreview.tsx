import { Linking, Platform, View } from 'react-native';
import { cellToLatLng, isValidCell } from 'h3-js';
import { AppText, Button } from './ui';
import { colors, radii, space } from './theme';

const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim();

export function GoogleMapPreview({ latitude, longitude, label, zoom = 17, showCoordinates = false }: {
  latitude: number;
  longitude: number;
  label: string;
  zoom?: number;
  showCoordinates?: boolean;
}) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;

  const point = latitude + ',' + longitude;
  const openUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point);
  const embedUrl = mapsKey
    ? 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(mapsKey) +
      '&q=' + encodeURIComponent(point) + '&center=' + encodeURIComponent(point) +
      '&zoom=' + zoom + '&maptype=roadmap'
    : '';

  return <View style={{ gap: space.xs }}>
    <AppText variant="small">{label}{showCoordinates ? ' · ' + point : ''}</AppText>
    <View style={{ minHeight: 220, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
      backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      {Platform.OS === 'web' && embedUrl ? (
        <iframe title={label + ' on Google Maps'} src={embedUrl} width="100%" height="220"
          loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
          style={{ display: 'block', width: '100%', height: 220, border: 0 }} />
      ) : (
        <View style={{ minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: space.sm, padding: space.md }}>
          <AppText variant="small">{Platform.OS === 'web'
            ? 'Add a restricted Google Maps Embed API key to show the map here.'
            : 'View this location on Google Maps.'}</AppText>
          <Button label="Open in Google Maps" variant="secondary" onPress={() => {
            Linking.openURL(openUrl).catch(() => undefined);
          }} />
        </View>
      )}
    </View>
  </View>;
}

export function ApproximatePropertyMap({ cell }: { cell?: string | null }) {
  if (!cell || !isValidCell(cell)) return null;
  const [latitude, longitude] = cellToLatLng(cell);
  return <GoogleMapPreview latitude={latitude} longitude={longitude}
    label="Approximate property location" zoom={14} />;
}
