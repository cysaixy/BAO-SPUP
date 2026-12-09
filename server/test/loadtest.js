// Peak-day load test: many clients take a number at the same moment.
// Checks that every ticket gets a unique, consecutive number and reports response times.
// Start the server first (npm run dev), then: npm run loadtest -- 200
import { api, letters, pool, setupFixture } from './helpers.js';

const N = Number(process.argv[2]) || 150;
const fx = await setupFixture('Z');
console.log(`Creating ${N} tickets at the same time on a temporary test service…`);

const times = [];
const started = Date.now();
const results = await Promise.all(Array.from({ length: N }, async (_, i) => {
  const t0 = performance.now();
  const r = await api('/tickets', {
    method: 'POST',
    body: { clientType: 'student', clientName: `Load ${letters(i)}`, clientIdNo: `LOAD-${i}-${Date.now()}`, serviceId: fx.serviceId },
  });
  times.push(performance.now() - t0);
  return r;
}));
const totalMs = Date.now() - started;

const ok = results.filter((r) => r.status === 201);
const numbers = ok.map((r) => Number(r.data.number.split('-')[1])).sort((a, b) => a - b);
const unique = new Set(numbers).size === numbers.length;
const consecutive = numbers.every((n, i) => n === i + 1);
times.sort((a, b) => a - b);
const pct = (p) => Math.round(times[Math.min(times.length - 1, Math.floor((p / 100) * times.length))]);

console.log(`\nSucceeded:        ${ok.length}/${N}`);
console.log(`Failed:           ${N - ok.length}${N - ok.length ? ` (${[...new Set(results.filter((r) => r.status !== 201).map((r) => r.status))].join(', ')})` : ''}`);
console.log(`Unique numbers:   ${unique ? 'yes' : 'NO — duplicates found'}`);
console.log(`Consecutive 1..N: ${consecutive ? 'yes' : 'no'}`);
console.log(`Total time:       ${totalMs} ms`);
console.log(`Response time:    median ${pct(50)} ms, 95th percentile ${pct(95)} ms, slowest ${pct(100)} ms`);

await fx.cleanup();
await pool.end();
process.exit(unique && ok.length === N ? 0 : 1);
