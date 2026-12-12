const { performance } = require('perf_hooks');
const { computePercentiles } = require('./src/prober');

const samples = Array.from({ length: 1000 }, (_, i) => (i * 7) % 250 + 1);
const N = 50_000;
const t0 = performance.now();
for (let i = 0; i < N; i++) computePercentiles(samples);
const t1 = performance.now();

console.log(`Percentile Engine (1,000-sample window): ${Math.round(N / ((t1 - t0) / 1000)).toLocaleString()} ops/sec`);
