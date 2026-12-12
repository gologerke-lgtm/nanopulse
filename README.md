# NanoPulse v1.0.0

Zero-dependency Node.js HTTP/TCP uptime monitor, latency percentile tracker (`p50`/`p95`/`p99`), and webhook outage alerter.

## Features
- **HTTP/HTTPS & Raw TCP Probing (`src/prober.js`):** Checks status codes, timeouts, and raw TCP socket reachability with sub-millisecond latency timing.
- **Consecutive-Failure State Machine (`NanoPulseMonitor`):** Eliminates false alarms by requiring configurable consecutive failures before firing `DOWN` and `RECOVERED` webhooks.
- **Rolling Latency Percentiles:** Computes `min`, `p50`, `p95`, `p99`, and `max` latency stats across sliding sample windows.

## Quick Start
    node bin/nanopulse.js https://example.com --interval 10000 --threshold 2
    npm test && npm run bench
