import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import { launch } from 'chrome-launcher';
import { gzipSync } from 'node:zlib';

// Explicit manifests keep populated, empty, local and hosted measurements distinct.
const [manifestFile, outputDirectory, sampleCount = '5'] = process.argv.slice(2);
const repetitions = Number(sampleCount);
if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 15 || repetitions % 2 === 0) {
  throw new Error('Choose an odd sample count between 1 and 15');
}
if (!manifestFile || !outputDirectory) throw new Error('Usage: node scripts/lighthouse-audit.mjs manifest.json output-directory');
const routes = JSON.parse(await readFile(manifestFile, 'utf8'));
if (!Array.isArray(routes) || !routes.length || routes.some(route =>
  !/^[a-z0-9-]+$/.test(route.name) || !URL.canParse(route.url) || !['http:', 'https:'].includes(new URL(route.url).protocol))) {
  throw new Error('Manifest requires named HTTP(S) routes');
}
await mkdir(outputDirectory, { recursive: true });
const summary = [];
for (const route of routes) {
  for (const device of ['mobile', 'desktop']) {
    const runs = [];
    for (let run = 1; run <= repetitions; run++) {
      const chrome = await launch({
        chromePath: process.env.CHROME_PATH,
        chromeFlags: ['--headless=new', '--no-first-run', '--no-default-browser-check'],
      });
      try {
        const result = await lighthouse(route.url, {
          port: chrome.port, output: ['json', 'html'], logLevel: 'error',
          onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        }, device === 'desktop' ? desktopConfig : undefined);
        if (!result) throw new Error('Lighthouse returned no report');
        const stem = path.join(outputDirectory, `${route.name}-${device}-${run}`);
        await writeFile(stem + '.json', result.report[0]);
        await writeFile(stem + '.html', result.report[1]);
        if (result.lhr.runtimeError) throw new Error(result.lhr.runtimeError.message);
        if (['localhost', '127.0.0.1'].includes(new URL(route.url).hostname) && result.artifacts.Trace?.traceEvents) {
          await writeFile(stem + '.trace.json.gz', gzipSync(JSON.stringify(result.artifacts.Trace)));
        }
        const scores = Object.fromEntries(Object.entries(result.lhr.categories).map(([key, value]) => [key, Math.round(value.score * 100)]));
        const metrics = Object.fromEntries(['first-contentful-paint', 'largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time'].map(key => [key, result.lhr.audits[key].numericValue]));
        const main = result.lhr.audits['network-requests'].details.items.find(item => item.resourceType === 'Document');
        if (!main || main.statusCode !== 200) throw new Error('Expected a successful document response');
        metrics['time-to-first-byte'] = result.lhr.audits.metrics.details.items[0].timeToFirstByte;
        runs.push({ scores, metrics, version: result.lhr.lighthouseVersion, userAgent: result.lhr.environment.hostUserAgent });
        console.log(route.name, device, run, JSON.stringify({ scores, metrics }));
      } finally {
        await chrome.kill();
      }
    }
    const median = values => values.sort((a, b) => a - b)[Math.floor(repetitions / 2)];
    summary.push({ route, device, runs,
      medianScores: Object.fromEntries(Object.keys(runs[0].scores).map(key => [key, median(runs.map(run => run.scores[key]))])),
      medianMetrics: Object.fromEntries(Object.keys(runs[0].metrics).map(key => [key, median(runs.map(run => run.metrics[key]))])),
    });
    await writeFile(path.join(outputDirectory, 'summary.json'), JSON.stringify(summary, null, 2));
  }
}
