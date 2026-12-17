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

// Anonymous search renders its first page directly. Only a handoff to the
// account-aware application needs the initial-search JSON payload.
export function hasGuestSearch(html) {
  return html.includes('<form action="/search" method="get"') &&
    html.includes('<h1>PGs in ') && html.includes('class="catalogue-grid"') &&
    !html.includes('id="initial-search"') && !html.includes('Demo listing') &&
    (/<a href="\/listing\/[a-f0-9-]{36}">/.test(html) || html.includes('No matching PGs.'));
}
