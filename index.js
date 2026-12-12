const http = require('http');
const https = require('https');
const { probeHttp, probeTcp, computePercentiles } = require('./src/prober');

function postWebhook(webhookUrl, payload) {
  return new Promise((resolve, reject) => {
    if (!webhookUrl) return resolve({ skipped: true });
    const url = new URL(webhookUrl);
    const body = JSON.stringify(payload);
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
      },
      (res) => {
        res.resume();
        resolve({ statusCode: res.statusCode });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

class NanoPulseMonitor {
  constructor({ failureThreshold = 2, maxSamples = 200, webhookUrl = null, onTransition = null } = {}) {
    this.failureThreshold = failureThreshold;
    this.maxSamples = maxSamples;
    this.webhookUrl = webhookUrl;
    this.onTransition = onTransition;
    this.targets = new Map();
  }

  addTarget(target) {
    this.targets.set(target.name, {
      ...target,
      status: 'UNKNOWN',
      consecutiveFailures: 0,
      latencies: [],
      lastCheck: null
    });
  }

  async checkAll() {
    const results = [];
    for (const state of this.targets.values()) {
      const res = state.type === 'tcp'
        ? await probeTcp(state.host, state.port, { timeoutMs: state.timeoutMs || 3000 })
        : await probeHttp(state.url, { timeoutMs: state.timeoutMs || 5000, expectedStatus: state.expectedStatus || 200 });

      state.lastCheck = { ...res, timestamp: new Date().toISOString() };
      if (res.ok) {
        state.latencies.push(res.latencyMs);
        if (state.latencies.length > this.maxSamples) state.latencies.shift();
        const wasDown = state.status === 'DOWN';
        state.consecutiveFailures = 0;
        state.status = 'UP';
        if (wasDown) {
          const event = { target: state.name, event: 'RECOVERED', latencyMs: res.latencyMs, timestamp: state.lastCheck.timestamp };
          if (this.onTransition) this.onTransition(event);
          postWebhook(this.webhookUrl, event).catch(() => {});
        }
      } else {
        state.consecutiveFailures++;
        if (state.consecutiveFailures >= this.failureThreshold && state.status !== 'DOWN') {
          state.status = 'DOWN';
          const event = { target: state.name, event: 'DOWN', error: res.error, failures: state.consecutiveFailures, timestamp: state.lastCheck.timestamp };
          if (this.onTransition) this.onTransition(event);
          postWebhook(this.webhookUrl, event).catch(() => {});
        }
      }

      results.push({
        name: state.name,
        status: state.status,
        consecutiveFailures: state.consecutiveFailures,
        lastCheck: state.lastCheck,
        stats: computePercentiles(state.latencies)
      });
    }
    return results;
  }
}

module.exports = { NanoPulseMonitor, postWebhook };
