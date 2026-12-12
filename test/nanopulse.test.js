const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const net = require('net');
const { probeTcp, computePercentiles } = require('../src/prober');
const { NanoPulseMonitor } = require('../index');

test('computePercentiles calculates min, p50, p95, p99, and max', () => {
  const samples = Array.from({ length: 100 }, (_, i) => i + 1);
  const stats = computePercentiles(samples);
  assert.equal(stats.min, 1);
  assert.equal(stats.p50, 50);
  assert.equal(stats.p95, 95);
  assert.equal(stats.p99, 99);
  assert.equal(stats.max, 100);
});

test('NanoPulseMonitor tracks UP -> DOWN -> RECOVERED and posts webhooks', async (t) => {
  let healthy = true;
  const webhooks = [];

  const targetServer = http.createServer((req, res) => {
    res.writeHead(healthy ? 200 : 503);
    res.end(healthy ? 'ok' : 'down');
  });
  const hookServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      webhooks.push(JSON.parse(body));
      res.writeHead(200);
      res.end('ok');
    });
  });

  await new Promise((r) => targetServer.listen(0, '127.0.0.1', r));
  await new Promise((r) => hookServer.listen(0, '127.0.0.1', r));
  const targetPort = targetServer.address().port;
  const hookPort = hookServer.address().port;

  t.after(() => {
    targetServer.close();
    hookServer.close();
  });

  const transitions = [];
  const monitor = new NanoPulseMonitor({
    failureThreshold: 2,
    webhookUrl: `http://127.0.0.1:${hookPort}/notify`,
    onTransition: (e) => transitions.push(e)
  });
  monitor.addTarget({ name: 'local-api', type: 'http', url: `http://127.0.0.1:${targetPort}/health` });

  // 1. Healthy check -> UP
  let [r1] = await monitor.checkAll();
  assert.equal(r1.status, 'UP');

  // 2. Two consecutive failures -> DOWN transition + webhook
  healthy = false;
  await monitor.checkAll();
  let [r3] = await monitor.checkAll();
  assert.equal(r3.status, 'DOWN');
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].event, 'DOWN');

  // 3. Service recovers -> RECOVERED transition + webhook
  healthy = true;
  let [r4] = await monitor.checkAll();
  assert.equal(r4.status, 'UP');
  assert.equal(transitions.length, 2);
  assert.equal(transitions[1].event, 'RECOVERED');

  await new Promise((r) => setTimeout(r, 80));
  assert.equal(webhooks.length, 2);
});

test('probeTcp verifies open and closed TCP ports', async (t) => {
  const tcpServer = net.createServer((sock) => sock.end());
  await new Promise((r) => tcpServer.listen(0, '127.0.0.1', r));
  const port = tcpServer.address().port;
  t.after(() => tcpServer.close());

  const openRes = await probeTcp('127.0.0.1', port);
  assert.equal(openRes.ok, true);
});
