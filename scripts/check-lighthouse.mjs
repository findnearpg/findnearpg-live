// Regression floor for a cold disposable CI run. Release targets remain 100.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const release = process.argv[3] === '--release';
const routes = JSON.parse(await readFile(new URL(release ? './release-lighthouse.json' : './ci-lighthouse.json', import.meta.url)));
const summaries = JSON.parse(await readFile(process.argv[2]));
const publicPages = new Set(['home', 'support', 'legal-terms', 'legal-privacy', 'account-deletion']);
for (const route of routes) {
  for (const device of ['mobile', 'desktop']) {
    const entry = summaries.find(r => r.device === device && r.route.name === route.name && r.route.url === route.url);
    assert.ok(entry?.runs?.length, 'Missing Lighthouse data for ' + route.name + ' ' + device);
    const scores = entry.medianScores;
    const metrics = entry.medianMetrics;
    const label = route.name + ' ' + device;
    for (const key of ['accessibility', 'best-practices']) assert.equal(scores[key], 100, label + ' ' + key);
    if (release) assert.ok(entry.runs.length >= 5, label + ' sample count');
    if (publicPages.has(route.name)) assert.equal(scores.seo, 100, label + ' SEO');
    // The fixture search is intentionally noindex. check-public-catalogue verifies that directive.
    assert.ok(scores.performance >= (device === 'mobile' ? 60 : 90), label + ' performance');
    assert.ok(metrics['cumulative-layout-shift'] <= 0.1, label + ' layout shift');
    console.log(label, scores, metrics);
  }
}
