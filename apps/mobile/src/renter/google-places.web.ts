type PlacePrediction = {
  structuredFormat?: { mainText?: { text?: string } };
  text?: { toString(): string };
};

type GooglePlacesLibrary = {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions(request: Record<string, unknown>): Promise<{
      suggestions: Array<{ placePrediction?: PlacePrediction }>;
    }>;
  };
};

type GoogleMapsWindow = Window & {
  google?: { maps?: { importLibrary(name: 'places'): Promise<GooglePlacesLibrary> } };
};

const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim();
let placesLibrary: Promise<GooglePlacesLibrary> | undefined;

function loadPlacesLibrary(): Promise<GooglePlacesLibrary> {
  const googleWindow = window as GoogleMapsWindow;
  if (googleWindow.google?.maps) return googleWindow.google.maps.importLibrary('places');
  if (!key) return Promise.reject(new Error('Google Maps key is not configured.'));
  if (!placesLibrary) {
    placesLibrary = new Promise<GooglePlacesLibrary>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-findnearpg-google-maps]');
      const script = existing ?? document.createElement('script');
      const timeout = window.setTimeout(() => reject(new Error('Google Maps did not load.')), 12000);
      const fail = () => {
        window.clearTimeout(timeout);
        reject(new Error('Google Maps did not load.'));
      };
      script.addEventListener('error', fail, { once: true });
      script.addEventListener('load', () => {
        window.clearTimeout(timeout);
        const maps = (window as GoogleMapsWindow).google?.maps;
        if (!maps) return reject(new Error('Google Maps Places is unavailable.'));
        void maps.importLibrary('places').then(resolve, reject);
      }, { once: true });
      if (!existing) {
        script.dataset.findnearpgGoogleMaps = 'true';
        script.async = true;
        script.nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? '';
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&v=weekly`;
        document.head.append(script);
      }
    }).catch(error => {
      placesLibrary = undefined;
      throw error;
    });
  }
  const request = placesLibrary;
  return request ?? Promise.reject(new Error('Google Maps Places is unavailable.'));
}

export async function googleAreaNames(query: string, city: string, signal: AbortSignal): Promise<string[]> {
  if (signal.aborted) return [];
  const places = await loadPlacesLibrary();
  if (signal.aborted) return [];
  const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: `${query}, ${city}`,
    includedRegionCodes: ['in'],
    includedPrimaryTypes: ['locality', 'sublocality', 'neighborhood'],
    language: 'en',
    region: 'in',
  });
  if (signal.aborted) return [];
  const names = suggestions.flatMap(({ placePrediction }) => {
    const name = placePrediction?.structuredFormat?.mainText?.text ?? placePrediction?.text?.toString();
    return name ? [name.trim()] : [];
  }).filter(name => name.length > 0 && name.length <= 80);
  return [...new Set(names)].slice(0, 5);
}
