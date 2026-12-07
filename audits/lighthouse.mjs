/**
 * Lighthouse (mobile, simulated slow 4G) against the production build.
 *   1. npm run build
 *   2. API_PROXY=http://localhost:5000 npm run preview -w client   (serves dist on :4173, /api proxied)
 *   3. node audits/lighthouse.mjs [baseUrl]        (LH_RUNS=3 by default)
 * Prints each page's four category scores and the biggest opportunities,
 * and exits non-zero if any page scores under 90 for performance.
 *
 * Each page is measured LH_RUNS times and the median run (by performance score) is kept,
 * as Lighthouse recommends: one run on a busy laptop can swing TBT by a second or more.
 *
 * Lighthouse also benchmarks the machine ("cpu" below). Its 4× mobile slowdown assumes a
 * desktop-class CPU (roughly 1000+); a laptop on battery or a busy machine scores far
 * lower and every result is inflated, so the script says so instead of failing quietly.
 */
import fs from 'node:fs';
import process from 'node:process';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const BASE = process.argv[2] || 'http://localhost:4173';
const PAGES = ['/', '/collections', '/styles/kano-babban-riga', '/academy', '/careers', '/blog', '/about', '/faq'];
const MIN = 90;
const RUNS = Math.max(1, Number(process.env.LH_RUNS) || 3);
const MIN_BENCHMARK = 1000;
let slowHost = false;

/** The run in the middle once sorted by performance score. */
const median = (runs) => [...runs].sort((a, b) => a.categories.performance.score - b.categories.performance.score)[Math.floor(runs.length / 2)];

const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'], chromePath: process.env.CHROME_PATH });
const rows = [];
let failed = false;
try {
  for (const path of PAGES) {
    const runs = [];
    for (let i = 0; i < RUNS; i += 1) {
      const { lhr: one } = await lighthouse(`${BASE}${path}`, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] });
      runs.push(one);
    }
    const lhr = median(runs);
    const spread = runs.map((r) => Math.round(r.categories.performance.score * 100)).sort((a, b) => a - b);
    const score = (k) => Math.round((lhr.categories[k]?.score || 0) * 100);
    const cpu = Math.round(lhr.environment.benchmarkIndex);
    if (cpu < MIN_BENCHMARK) slowHost = true;
    const row = { path, cpu, runs: spread, perf: score('performance'), a11y: score('accessibility'), bp: score('best-practices'), seo: score('seo'), lcp: lhr.audits['largest-contentful-paint'].displayValue, tbt: lhr.audits['total-blocking-time'].displayValue, cls: lhr.audits['cumulative-layout-shift'].displayValue };
    const opps = Object.values(lhr.audits)
      .filter((a) => a.details?.type === 'opportunity' && a.score !== null && a.score < 0.9 && a.details.overallSavingsMs > 50)
      .sort((a, b) => b.details.overallSavingsMs - a.details.overallSavingsMs)
      .slice(0, 3)
      .map((a) => `${a.title} (~${Math.round(a.details.overallSavingsMs)} ms)`);
    const lowA11y = Object.values(lhr.audits).filter((a) => a.score === 0 && lhr.categories.accessibility.auditRefs.some((r) => r.id === a.id)).map((a) => a.id);
    rows.push({ ...row, opps, lowA11y });
    if (row.perf < MIN) failed = true;
    console.log(`${path.padEnd(28)} perf ${row.perf}${RUNS > 1 ? ` (runs ${spread.join('/')})` : ''}  a11y ${row.a11y}  bp ${row.bp}  seo ${row.seo}   LCP ${row.lcp}  TBT ${row.tbt}  CLS ${row.cls}  cpu ${cpu}`);
    for (const o of opps) console.log(`    · ${o}`);
    if (lowA11y.length) console.log(`    a11y: ${lowA11y.join(', ')}`);
  }
} finally {
  await chrome.kill();
}
if (slowHost) {
  console.log(`\n⚠ This machine benchmarked under ${MIN_BENCHMARK} (see "cpu"): it is busy or running on battery,`);
  console.log('  so performance scores are pessimistic. Plug in, close heavy apps and run again before trusting them.');
}
fs.mkdirSync('test-results', { recursive: true });
fs.writeFileSync('test-results/lighthouse.json', JSON.stringify(rows, null, 2));
process.exit(failed ? 1 : 0);
