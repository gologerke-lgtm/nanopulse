const http = require('http');
const https = require('https');
const net = require('net');
const { performance } = require('perf_hooks');

function probeHttp(targetUrl, { timeoutMs = 5000, expectedStatus = 200 } = {}) {
  return new Promise((resolve) => {
    const url = new URL(targetUrl);
    const client = url.protocol === 'https:' ? https : http;
    const start = performance.now();

    const req = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'GET',
        timeout: timeoutMs
      },
      (res) => {
        res.resume();
        const latencyMs = Number((performance.now() - start).toFixed(2));
        const ok = Array.isArray(expectedStatus)
          ? expectedStatus.includes(res.statusCode)
          : res.statusCode === expectedStatus;
        resolve({ ok, statusCode: res.statusCode, latencyMs, error: ok ? null : `Unexpected status ${res.statusCode}` });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, statusCode: 0, latencyMs: timeoutMs, error: 'Request timeout' });
    });

    req.on('error', (err) => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      resolve({ ok: false, statusCode: 0, latencyMs, error: err.message });
    });

    req.end();
  });
}

function probeTcp(host, port, { timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);

    socket.connect(port, host, () => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      socket.destroy();
      resolve({ ok: true, latencyMs, error: null });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ ok: false, latencyMs: timeoutMs, error: 'TCP timeout' });
    });

    socket.on('error', (err) => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      socket.destroy();
      resolve({ ok: false, latencyMs, error: err.message });
    });
  });
}

function computePercentiles(samples) {
  if (!samples.length) return { count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
  return {
    count: sorted.length,
    min: sorted[0],
    p50: pick(0.5),
    p95: pick(0.95),
    p99: pick(0.99),
    max: sorted[sorted.length - 1]
  };
}

module.exports = { probeHttp, probeTcp, computePercentiles };
