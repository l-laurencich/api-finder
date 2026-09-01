#!/usr/bin/env node
/**
 * dax-chart-server.js — local HTTP endpoint that renders the intraday DAX chart as a static
 * PNG, for use as a Movable Ink "dynamic image" source.
 *
 * Why this exists: email clients can't run JS or open WebSockets, so whatever renders the DAX
 * intraday chart in an email has to already be a plain raster image by the time Movable Ink
 * resolves it. This server builds a Chart.js config from generateIntradayDax() (dax-data.js)
 * and renders it via QuickChart (https://quickchart.io) — a hosted Chart.js-to-PNG API — then
 * streams the resulting PNG straight back. Point Movable Ink's dynamic image block at this
 * server's /chart/dax.png URL and every resolve re-renders with fresh data.
 *
 * This demo calls the public quickchart.io instance for convenience. Before this goes near
 * production with real Börse Stuttgart data, self-host QuickChart (its Docker image) so
 * intraday index data never transits a third party — see CLAUDE.md discussion. The only line
 * that would change is QUICKCHART_URL below.
 *
 * Also swap generateIntradayDax() (dax-data.js) for Börse Stuttgart's real internal market-data
 * feed before production — it's currently a seeded mock generator for demo purposes only.
 *
 * Usage:
 *   node dax-chart-server.js [--port=3000]
 *
 * Endpoints:
 *   GET /chart/dax.png[?date=YYYY-MM-DD&width=600&height=300&theme=light|dark]
 *   GET /chart/dax/data[?date=YYYY-MM-DD]   (raw {labels,values,meta} JSON, for debugging)
 *
 * Examples:
 *   curl "http://localhost:3000/chart/dax.png" -o dax.png
 *   curl "http://localhost:3000/chart/dax/data"
 */

import { createServer } from 'http';
import { generateIntradayDax } from './dax-data.js';

const QUICKCHART_URL = 'https://quickchart.io/chart';

const THEMES = {
  light: { up: '#0a7a3d', down: '#c0392b', grid: '#e5e5e5', text: '#333333', bg: 'white' },
  dark: { up: '#3ddc84', down: '#ff6b5e', grid: '#3a3a3a', text: '#e5e5e5', bg: '#1c1c1c' },
};

function buildChartConfig({ labels, values, meta }, theme) {
  const t = THEMES[theme] || THEMES.light;
  const up = meta.changePct >= 0;
  const lineColor = up ? t.up : t.down;

  return {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'DAX',
          data: values,
          borderColor: lineColor,
          backgroundColor: up ? 'rgba(10,122,61,0.12)' : 'rgba(192,57,43,0.12)',
          fill: true,
          pointRadius: 0,
          borderWidth: 2,
          tension: 0.25,
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: false },
        title: {
          display: true,
          text: `DAX  ${meta.close.toLocaleString('de-DE')}  (${up ? '+' : ''}${meta.changePct}%)`,
          color: t.text,
          font: { size: 16 },
        },
      },
      scales: {
        x: {
          ticks: { maxTicksLimit: 6, color: t.text },
          grid: { color: t.grid },
        },
        y: {
          ticks: { color: t.text },
          grid: { color: t.grid },
        },
      },
    },
  };
}

async function renderChartPng({ date, width, height, theme }) {
  const series = generateIntradayDax({ date });
  const chart = buildChartConfig(series, theme);

  const res = await fetch(QUICKCHART_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chart,
      version: '3', // chart config below uses v3's options.plugins.{legend,title} shape
      width,
      height,
      backgroundColor: (THEMES[theme] || THEMES.light).bg,
      devicePixelRatio: 2, // crisp on retina email clients
      format: 'png',
    }),
  });

  if (!res.ok) {
    throw new Error(`QuickChart render failed: HTTP ${res.status} — ${await res.text()}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const argv = process.argv.slice(2);
  const portArg = argv.find((a) => a.startsWith('--port='));
  const port = portArg ? parseInt(portArg.slice('--port='.length), 10) : 3000;

  const server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://localhost:${port}`);
    const date = reqUrl.searchParams.get('date') || undefined;

    if (reqUrl.pathname === '/chart/dax.png') {
      const width = parseInt(reqUrl.searchParams.get('width') || '600', 10);
      const height = parseInt(reqUrl.searchParams.get('height') || '300', 10);
      const theme = reqUrl.searchParams.get('theme') === 'dark' ? 'dark' : 'light';

      console.error(`[dax-chart-server] GET /chart/dax.png date=${date || 'today'} ${width}x${height} theme=${theme}`);

      try {
        const png = await renderChartPng({ date, width, height, theme });
        res.writeHead(200, {
          'content-type': 'image/png',
          'cache-control': 'no-store', // always re-render — this is the "dynamic" part
        });
        res.end(png);
      } catch (e) {
        console.error('[dax-chart-server] render error:', e.message);
        res.writeHead(502, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
      return;
    }

    if (reqUrl.pathname === '/chart/dax/data') {
      const data = generateIntradayDax({ date });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data, null, 2));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      error: 'not found',
      hint: 'GET /chart/dax.png[?date=YYYY-MM-DD&width=600&height=300&theme=light|dark] or GET /chart/dax/data',
    }));
  });

  server.listen(port, () => {
    console.error(`[dax-chart-server] listening on http://localhost:${port}`);
    console.error(`[dax-chart-server] try: curl "http://localhost:${port}/chart/dax.png" -o dax.png`);
  });

  const shutdown = () => {
    console.error('\n[dax-chart-server] shutting down...');
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
