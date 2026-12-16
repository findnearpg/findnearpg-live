import { Asset } from 'expo-asset';

const image = (asset: number) => {
  return Asset.fromModule(asset).uri;
};
const small = image(require('../assets/bengaluru-640.webp'));
const medium = image(require('../assets/bengaluru-960.webp'));
const large = image(require('../assets/bengaluru-1320.webp'));

export function Skyline({ horizontal }: { horizontal: boolean }) {
  return <img className={horizontal ? 'skyline skyline-wide' : 'skyline'}
    src={large} srcSet={`${small} 640w, ${medium} 960w, ${large} 1320w`}
    sizes="(min-width: 1200px) 660px, (min-width: 880px) 57vw, (min-width: 560px) 520px, calc(100vw - 32px)"
    width={1320} height={411} alt="Bengaluru skyline" loading="eager" fetchPriority="high" />;
}
