// These smoke checks cannot establish owner consent or verify a physical property.
export function hasPublishedInventory(body) {
  const first = body?.items?.[0];
  return Number.isSafeInteger(body?.total) && body.total > 0 &&
    Array.isArray(body.items) && body.items.length === 1 &&
    first?.status === 'approved' && first.isDemo === false &&
    typeof first.id === 'string' && Boolean(first.id) && first.moderationNote === null &&
    Number.isSafeInteger(first.minRent) && first.minRent > 0;
}

export function previewExcluded(headers) {
  const rules = headers.get('x-robots-tag')?.toLowerCase().split(/[,\s]+/) ?? [];
  return rules.includes('noindex') && rules.includes('nofollow') &&
    !rules.includes('index') && !rules.includes('follow');
}
