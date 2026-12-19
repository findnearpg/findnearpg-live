import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Pin } from '@findnearpg/shared';
import { AppText, Button, Field } from './ui';
import { space } from './theme';
import { GoogleMapPreview } from './GoogleMapPreview';

export function pinText(pin?: Pin | null) {
  return pin ? pin.lat + ', ' + pin.lng : '';
}

export function parsePin(text: string) {
  if (!text.trim()) return null;
  const pair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(text.trim());
  return pair ? { lat: Number(pair[1]), lng: Number(pair[2]) } : { lat: NaN, lng: NaN };
}

export function PropertyPin({ value, change, error, onLocation }: {
  value: string; change: (value: string) => void; error?: string;
  onLocation?: (coords: { latitude: number; longitude: number; accuracy: number | null }, signal: AbortSignal) => Promise<void>;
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
      let suggestionsAvailable = true;
      try {
        await onLocation?.({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }, controller.signal);
      } catch {
        suggestionsAvailable = false;
      }
      if (controller.signal.aborted) return;
      if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude) ||
          Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) {
        setMessage('GPS returned invalid coordinates. Paste a valid latitude and longitude.');
        return;
      }
      change(coords.latitude.toFixed(6) + ', ' + coords.longitude.toFixed(6));
      const quality = coords.accuracy === null || !Number.isFinite(coords.accuracy)
        ? 'GPS accuracy is unavailable. '
        : 'GPS accuracy is about ' + (coords.accuracy >= 1000
          ? (coords.accuracy / 1000).toFixed(1) + ' km. '
          : Math.ceil(coords.accuracy) + ' m. ');
      setMessage(quality + 'Pin filled. Check it on the map before saving.' +
        (suggestionsAvailable ? '' : ' Address suggestions were unavailable; fill those fields manually.'));
    } catch {
      if (!controller.signal.aborted) setMessage('Location unavailable. Allow access or paste coordinates.');
    } finally {
      clearTimeout(timer);
      stop();
    }
  }
  const pin = parsePin(value);
  const validPin = pin && Number.isFinite(pin.lat) && Number.isFinite(pin.lng) &&
    Math.abs(pin.lat) <= 90 && Math.abs(pin.lng) <= 180;
  return <View style={{ gap: space.xs }}>
    <Field label="Property pin (optional)" value={value} editable={!busy} maxLength={55}
      onChangeText={text => { setMessage(''); change(text); }} placeholder="Latitude, longitude"
      error={error ? 'Enter latitude (-90 to 90), then longitude (-180 to 180), separated by a comma.' : undefined} />
    <AppText variant="small">Use GPS while at the PG to appear in nearby searches. Without a pin, renters can still search by area. Changing a published pin requires review.</AppText>
    <Button label="Use GPS at this property" loading={busy} variant="secondary" onPress={locate} />
    {validPin && <GoogleMapPreview latitude={pin.lat} longitude={pin.lng}
      label="Property pin preview" showCoordinates />}
    {!!message && <AppText accessibilityLiveRegion="polite">{message}</AppText>}
  </View>;
}
