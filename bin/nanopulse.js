#!/usr/bin/env node
const { NanoPulseMonitor } = require('../index');

const args = process.argv.slice(2);
if (!args.length || args.includes('--help') || args.includes('-h')) {
  console.log(`
NanoPulse v1.0.0 - Zero-Dependency HTTP/TCP Uptime & Latency Monitor

Usage:
  nanopulse <url> [--interval 10000] [--threshold 2] [--webhook https://...]
`);
  process.exit(0);
}

function getFlag(name, fallback) {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const targetUrl = args[0];
const intervalMs = Number(getFlag('--interval', 10000));
const failureThreshold = Number(getFlag('--threshold', 2));
const webhookUrl = getFlag('--webhook', process.env.NANOPULSE_WEBHOOK_URL || null);

const monitor = new NanoPulseMonitor({
  failureThreshold,
  webhookUrl,
  onTransition: (e) => console.error(`[ALERT] ${e.timestamp} ${e.target} -> ${e.event} (${e.error || e.latencyMs + 'ms'})`)
});

monitor.addTarget({ name: targetUrl, type: 'http', url: targetUrl });

async function loop() {
  const [r] = await monitor.checkAll();
  console.log(`[${r.status}] ${r.name} | latency=${r.lastCheck.latencyMs}ms | p50=${r.stats.p50}ms p95=${r.stats.p95}ms`);
}

loop();
setInterval(loop, intervalMs);
