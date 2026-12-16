import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import type { Pin } from '@findnearpg/shared';
import { AppText, Button, Field } from './ui';
import { space } from './theme';

export function pinText(pin?: Pin | null) {
  return pin ? pin.lat + ', ' + pin.lng : '';
}

export function parsePin(text: string) {
  if (!text.trim()) return null;
  const pair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(text.trim());
  return pair ? { lat: Number(pair[1]), lng: Number(pair[2]) } : { lat: NaN, lng: NaN };
}

export function PropertyPin({ value, change, error }: {
  value: string; change: (value: string) => void; error?: string;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function locate() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    const stop = () => {
      if (active.current === controller) {
        setBusy(false);
        active.current = null;
      }
    };
    const timer = setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort();
        setMessage('Location timed out. Try again or paste coordinates.');
        stop();
      }
    }, 20000);
    try {
      const location = await import('expo-location');
      if (controller.signal.aborted) return;
      const permission = await location.requestForegroundPermissionsAsync();
      if (controller.signal.aborted) return;
      if (!permission.granted) throw new Error();
      const { coords } = await location.getCurrentPositionAsync({ accuracy: location.Accuracy.High });
      if (controller.signal.aborted) return;
      if (coords.accuracy === null || coords.accuracy > 100) {
        setMessage('Location is too imprecise. Paste coordinates or try again outside.');
        return;
      }
      change(coords.latitude.toFixed(6) + ', ' + coords.longitude.toFixed(6));
      setMessage('Pin captured within about ' + Math.ceil(coords.accuracy) + ' m. Check before saving.');
    } catch {
      if (!controller.signal.aborted) setMessage('Location unavailable. Allow access or paste coordinates.');
    } finally {
      clearTimeout(timer);
      stop();
    }
  }
  const pin = parsePin(value);
  return <View style={{ gap: space.xs }}>
    <Field label="Property pin (optional)" value={value} editable={!busy} maxLength={55}
      onChangeText={text => { setMessage(''); change(text); }} placeholder="Latitude, longitude"
      error={error ? 'Enter latitude (-90 to 90), then longitude (-180 to 180), separated by a comma.' : undefined} />
    <AppText variant="small">Use GPS while at the PG to appear in nearby searches. Without a pin, renters can still search by area. Changing a published pin requires review.</AppText>
    <Button label="Use GPS at this property" loading={busy} variant="secondary" onPress={locate} />
    {pin && Math.abs(pin.lat) <= 90 && Math.abs(pin.lng) <= 180 && (
      <Button label="Check pin on OpenStreetMap" variant="ghost" onPress={() => {
        Linking.openURL('https://www.openstreetmap.org/?mlat=' + pin.lat + '&mlon=' + pin.lng + '#map=18/' + pin.lat + '/' + pin.lng)
          .catch(() => setMessage('Could not open OpenStreetMap. Check your coordinates manually.'));
      }} />
    )}
    {!!message && <AppText accessibilityLiveRegion="polite">{message}</AppText>}
  </View>;
}
