import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

type Illustration = 'single' | 'twin' | 'available' | 'rating';

function Bed({ x, width }: { x: number; width: number }) {
  return (
    <G transform={`translate(${x} 0)`}>
      <Rect x="3" y="22" width={width - 6} height="30" rx="5" fill="#fff" />
      <Rect x="3" y="22" width={width - 6} height="30" rx="5" fill="currentColor" fillOpacity={0.2} />
      <Rect x="9" y="29" width={width - 18} height="12" rx="4" fill="#fff" />
      <Rect x="0" y="38" width={width} height="19" rx="4" fill="#fff" />
      <Path d={`M0 43h${width}v10H0z`} fill="currentColor" fillOpacity={0.36} />
      <Path d={`M4 57v4m${width - 8} -4v4`} strokeWidth={3} />
    </G>
  );
}

/** Decorative spot art for search filters. Each press target supplies its own label. */
export function RoomArt({ kind, ink, width }: { kind: Illustration; ink: string; width: number }) {
  return (
    <Svg width={width} height={width * 0.75} viewBox="0 0 96 72" color={ink} accessible={false} aria-hidden>
      <Ellipse cx="48" cy="62" rx="44" ry="4" fill={ink} opacity={0.1} />
      <G stroke={ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {kind === 'single' && <>
          <Bed x={7} width={54} />
          <Rect x="66" y="42" width="22" height="15" rx="2" fill="#fff" />
          <Path d="M69 57v4m16-4v4M75 49h4m-2-7V30" />
          <Path d="M68 30l4-13h10l4 13z" fill={ink} fillOpacity={0.2} />
          <Path d="M30 13h8m-4-4v8M16 9h1" />
        </>}
        {kind === 'twin' && <>
          <Bed x={4} width={38} />
          <Bed x={54} width={38} />
          <Path d="M48 4v9m-6 6h12l-3-6h-6z" fill="#fff" />
          <Path d="M43 24l-2 2m7-2v4m5-4 2 2" />
        </>}
        {kind === 'available' && <>
          <Path d="M24 61V11h39v50M14 61h62" fill="#fff" />
          <Path d="M24 11l25-6v53l-25 3z" fill="#fff" />
          <Path d="M24 11l25-6v53l-25 3z" fill={ink} fillOpacity={0.22} />
          <Circle cx="42" cy="34" r="1.5" fill={ink} />
          <Circle cx="66" cy="43" r="16" fill={ink} />
          <Path d="M59 43l5 5 10-11" stroke="#fff" strokeWidth={3} />
          <Path d="M75 16h8m-4-4v8" />
        </>}
        {kind === 'rating' && <>
          <Path d="M34 40l-8 21 12-4 7 8 6-22m10-4 9 22-12-4-7 8-5-20" fill="#fff" />
          <Circle cx="48" cy="28" r="23" fill="#fff" />
          <Circle cx="48" cy="28" r="19" fill={ink} fillOpacity={0.13} />
          <Path d="M48 15l4 8 9 1-6.5 6.4L56 40l-8-4.5-8 4.5 1.5-9.6L35 24l9-1z" fill="#F6BB55" />
          <Path d="M9 36h10m-5-5v10m62-25h9m-4.5-4.5v9M17 14h1m60 28h1" />
        </>}
      </G>
    </Svg>
  );
}
