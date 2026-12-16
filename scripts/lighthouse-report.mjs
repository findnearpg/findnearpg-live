// Generate a local release evidence index. Require complete cold samples, paired
// traces and HTTP success. Keep private browser profiles out of the repository.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const [manifest, directory, ...comparisons] = process.argv.slice(2);
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const baseline = comparisons.flatMap(json);
const routes = json(manifest);
const data = json(path.join(directory, 'summary.json'));
const digests = [];
const rows = [];
const records = [];
const hash = file => createHash('sha256').update(readFileSync(path.join(directory, file))).digest('hex');
const metricIds = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'time-to-first-byte'];
const show = (stats, key) => key === 'cumulative-layout-shift' ? stats[key].toFixed(3) : Math.round(stats[key]);
const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
assert.equal(data.length, routes.length * 2);
assert.equal(new Set(routes.map(r => r.name)).size, routes.length);
for (const device of ['mobile', 'desktop']) {
  let html = '';
  for (const route of routes) {
    assert.match(route.name, /^[a-z0-9-]+$/);
    const matches = entry => entry.device === device && entry.route.name === route.name;
    const entry = data.find(matches);
    assert.equal(entry.route.url, route.url);
    const { runs, medianScores, medianMetrics } = entry;
    assert.ok(runs.length >= 5 && runs.length % 2 === 1);
    const prior = baseline.find(matches)?.medianScores.performance ?? '—';
    for (const [keys, medians, field] of [[categories, medianScores, 'scores'], [metricIds, medianMetrics, 'metrics']]) {
      for (const key of keys) {
        const sorted = runs.map(r => r[field][key]).sort((a,b) => a-b);
        assert.ok(sorted.every(Number.isFinite));
        assert.equal(sorted[Math.floor(sorted.length / 2)], medians[key]);
      }
    }
    let links = '';
    for (const [i, run] of runs.entries()) {
      const id = route.name + '-' + device + '-' + (i + 1);
      const report = json(path.join(directory, id + '.json'));
      assert.ok(!report.runtimeError);
      assert.equal(report.requestedUrl, route.url);
      assert.equal(report.configSettings.formFactor, device);
      const audits = report.audits;
      assert.equal(audits['network-requests'].details.items.find(r => r.resourceType === 'Document').statusCode, 200);
      for (const key of categories) assert.equal(Math.round(report.categories[key].score * 100), run.scores[key]);
      for (const key of metricIds) {
        const value = key === 'time-to-first-byte' ? audits.metrics.details.items[0].timeToFirstByte : audits[key].numericValue;
        assert.equal(value, run.metrics[key]);
      }
      const trace = JSON.parse(gunzipSync(readFileSync(path.join(directory, id + '.trace.json.gz'))));
      assert.ok(trace.traceEvents?.length);
      for (const ext of ['.json', '.html', '.trace.json.gz']) digests.push(hash(id + ext) + '  ' + id + ext);
      const cpu = audits['bootup-time'].numericValue;
      records.push({ id, traceEvents: trace.traceEvents.length, bootupMs: cpu, longTasks: audits['long-tasks']?.details?.items?.length,
        ...run, misses: Object.values(audits).filter(a => a.score != null && a.score < 1).map(a => a.id) });
      links += '<li><a href="' + id + '.html">' + run.scores.performance + '</a> · <a href="' + id + '.json">JSON</a> · <a href="' + id + '.trace.json.gz">Trace</a></li>';
    }
    const scores = categories.map(k => medianScores[k]);
    const metrics = metricIds.map(key => show(medianMetrics, key));
    rows.push('| ' + [route.name, device, prior, runs.map(r => r.scores.performance).join(', '), ...scores, ...metrics].join(' | ') + ' |');
    html += '<tr><th scope="row">' + route.name + '</th><td>' + prior + '</td>' +
      [...scores, ...metrics].map(v => '<td>' + v + '</td>').join('') + '<td><ol>' + links + '</ol></td></tr>';
  }
  const labels = ['Route','Prior','Performance','Access.','Practices','SEO','FCP','LCP','TBT','CLS','TTFB','Reports by run'];
  writeFileSync(path.join(directory, device + '.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>FindNearPG · ${device} Lighthouse</title>
<style>body{margin:auto;padding:3vw;color:#202321;background:#fcfcfb;font:16px/1.5 system-ui,sans-serif}a{color:#983315}a:focus{outline:3px solid #166553}nav a,li a{display:inline-block;padding:6px}h1{font-size:clamp(1.55rem,4vw,2.8rem)}div{overflow:auto}table{width:100%;background:white;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:10px;text-align:right;border-bottom:1px solid #ddd;white-space:nowrap}th:first-child,td:last-child{text-align:left}thead{background:#fff0e7}th{color:#155b4d}td:nth-child(3){font-size:1.5rem;font-weight:bold}p{max-width:82ch}</style>
<nav><b>FindNearPG</b> <a href="mobile.html">Mobile</a> <a href="desktop.html">Desktop</a> <a href="reports.sha256">Checksums</a></nav>
<h1>Lighthouse · ${device}</h1><p>Local production export with isolated demonstration records. Medians of ${data[0].runs.length} cold runs. Timings in milliseconds. CLS is unitless. Prior shows the previous candidate’s median performance where available. The first link in each numbered item gives the performance score and opens the full report.</p>
<p>Search and sample listings intentionally exclude indexing. Field responsiveness, real content and hosted delivery require separate verification.</p>
<div tabindex="0" role="region" aria-label="Scrollable Lighthouse measurements"><table><thead><tr>${labels.map(label => '<th scope="col">' + label + '</th>').join('')}</tr></thead><tbody>${html}</tbody></table></div></html>`);
}
writeFileSync(path.join(directory, 'reports.sha256'), digests.join('\n') + '\n');
writeFileSync(path.join(directory, 'scores.md'), rows.join('\n') + '\n');
writeFileSync(path.join(directory, 'verified.json'), JSON.stringify(records, null, 2));
console.log(records.length + ' reports checked against ' + digests.length + ' files');
