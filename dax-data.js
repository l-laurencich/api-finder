/**
 * dax-data.js — intraday DAX series for the chart-image demo.
 *
 * DEMO / PLACEHOLDER DATA ONLY. Börse Stuttgart's real intraday DAX feed is a licensed
 * WebSocket stream (see CLAUDE.md discussion — wss://frontgate-sitecore-bsg.factsetdigitalsolutions.com/ws,
 * binary protocol), not something this repo scrapes or redistributes. generateIntradayDax()
 * fabricates a plausible-looking Xetra trading-day series (09:00–17:30 CET, 5-min steps) via a
 * seeded random walk, purely so dax-chart-server.js has something to render for the demo.
 * Swap this for a call into Börse Stuttgart's own internal market-data feed before this goes
 * anywhere near production — the rest of the pipeline (chart config, QuickChart render, HTTP
 * endpoint) doesn't change either way, only where {labels, values} comes from.
 */

// mulberry32 — small deterministic PRNG so the same date always renders the same chart
// (repeated Movable Ink resolves / demo reloads within a day shouldn't jitter the line).
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromDate(dateStr) {
  let h = 0;
  for (let i = 0; i < dateStr.length; i++) {
    h = (Math.imul(h, 31) + dateStr.charCodeAt(i)) | 0;
  }
  return h;
}

function formatTime(minutesFromMidnight) {
  const h = Math.floor(minutesFromMidnight / 60);
  const m = minutesFromMidnight % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * @param {object} opts
 * @param {string} [opts.date] - YYYY-MM-DD, defaults to today (UTC). Seeds the random walk so
 *   the same date always reproduces the same series.
 * @param {number} [opts.openValue] - starting index level.
 * @returns {{ labels: string[], values: number[], meta: { date: string, open: number, close: number, changePct: number } }}
 */
export function generateIntradayDax({ date, openValue = 24500 } = {}) {
  const dateStr = date || new Date().toISOString().slice(0, 10);
  const rand = mulberry32(seedFromDate(dateStr));

  const START_MIN = 9 * 60; // 09:00 Xetra open
  const END_MIN = 17 * 60 + 30; // 17:30 Xetra close
  const STEP_MIN = 5;

  const labels = [];
  const values = [];

  let value = openValue;
  // mild deterministic drift for the day so the line isn't pure noise
  const drift = (rand() - 0.5) * 0.00015;

  for (let t = START_MIN; t <= END_MIN; t += STEP_MIN) {
    labels.push(formatTime(t));
    const shock = (rand() - 0.5) * 0.0011; // ~0.05% typical per-tick move
    value = value * (1 + drift + shock);
    values.push(Math.round(value * 100) / 100);
  }

  const open = values[0];
  const close = values[values.length - 1];
  const changePct = Math.round(((close - open) / open) * 10000) / 100;

  return { labels, values, meta: { date: dateStr, open, close, changePct } };
}
