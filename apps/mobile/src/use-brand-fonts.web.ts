// Font faces and the two critical preloads are in the exported HTML. Text can
// render immediately with a fallback instead of waiting for four font downloads.
export function useBrandFonts() {
  return [true, null] as const;
}
