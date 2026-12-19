import { computePointPosition } from './timeline-model.js';

// Sweep the clipped endpoints once. Events at a boundary belong to the
// following bucket, and simultaneous finishes precede starts.
export function computeConcurrencySeries(intervals, rangeInfo, { buckets = 48 } = {}) {
  const counts = Array(Number.isInteger(buckets) && buckets > 0 ? buckets : 48).fill(0);
  const series = { counts, peak: 0, peakAt: null };
  const { startMs, endMs } = rangeInfo ?? {};
  if (!(endMs > startMs)) return series;

  const events = [];
  for (const interval of intervals) {
    if (!Number.isFinite(interval.startMs) || !Number.isFinite(interval.endMs)) continue;
    const from = Math.max(startMs, interval.startMs);
    const to = Math.min(endMs, interval.endMs);
    if (to > from) events.push([from, 1], [to, -1]);
  }
  events.sort(([a, x], [b, y]) => a - b || x - y);
  let active = 0;
  let cursor = 0;
  const boundary = i => startMs + (endMs - startMs) * i / counts.length;
  for (let i = 0; i < counts.length; i++) {
    const from = boundary(i);
    const to = boundary(i + 1);
    while (cursor < events.length && events[cursor][0] <= from) active += events[cursor++][1];
    counts[i] = active;
    let at = from;
    while (cursor < events.length && events[cursor][0] < to) {
      const [time, delta] = events[cursor++];
      active += delta;
      if (active > counts[i]) {
        counts[i] = active;
        at = time;
      }
    }
    if (counts[i] > series.peak) {
      series.peak = counts[i];
      series.peakAt = at;
    }
  }
  return series;
}

export function renderConcurrencySparkline(doc, { counts, peak }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Concurrent tasks and sessions · Peak ${peak}`);
  const height = Math.max(1, peak);
  svg.setAttribute('viewBox', `0 0 ${counts.length} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const path = doc.createElementNS(ns, 'path');
  const steps = counts.map((count, i) => `V${height - count}H${i + 1}`).join('');
  path.setAttribute('d', `M0 ${height}${steps}V${height}`);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return svg;
}

export function computeZoomWindow(rangeInfo, startPct, endPct, { minDurationMs = 60_000 } = {}) {
  if (!rangeInfo?.validAxis || !Number.isFinite(startPct) || !Number.isFinite(endPct)) return null;
  const { startMs, endMs, durationMs } = rangeInfo;
  const time = pct => startMs + Math.round(durationMs * Math.min(100, Math.max(0, pct)) / 100);
  const a = time(Math.min(startPct, endPct));
  const b = time(Math.max(startPct, endPct));
  const width = Math.min(durationMs, Math.max(minDurationMs, b - a));
  const left = Math.max(startMs, Math.min(endMs - width, Math.round((a + b - width) / 2)));
  return { startMs: left, endMs: left + width };
}

export function computeNowLinePosition(rangeInfo, nowMs) {
  const point = computePointPosition(nowMs, rangeInfo);
  return point?.inside ? point.pct : null;
}

// Stop walking at the track: a row button outside it is a valid drag target.
function findTrack(target, root) {
  for (let node = target; node && node !== root; node = node.parentNode) {
    if (node.matches('button, a, input, select, textarea, summary, [role="button"], [tabindex], .tl-pin')) return null;
    if (node.matches('.axis-t, .gantt')) return node;
  }
  return null;
}

export function bindTimelineZoom(root, doc, changeRange) {
  let range;
  let brushes = [];
  let drag;
  let clickTimer;

  function disarm() {
    root.removeEventListener('click', guardClick, true);
    clearTimeout(clickTimer);
  }

  function guardClick(event) {
    disarm();
    if (event.detail === 0) return; // Keyboard activation.
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function cancel() {
    if (!drag) return;
    drag = null;
    for (const b of brushes) b.hidden = true;
    doc.removeEventListener('pointermove', move);
    doc.removeEventListener('pointerup', finish);
    doc.removeEventListener('pointercancel', onCancel);
  }

  function onCancel(event) {
    if (drag?.id === event.pointerId) cancel();
  }

  function down(event) {
    if (drag || !brushes.length || range.durationMs <= 60_000 || event.button !== 0 || event.isPrimary === false) return;
    const track = findTrack(event.target, root);
    const rect = track?.getBoundingClientRect();
    if (!rect?.width) return;
    const pct = x => Math.min(100, Math.max(0, (x - rect.left) * 100 / rect.width));
    drag = { id: event.pointerId, x: event.clientX, pct, start: pct(event.clientX), brushing: false };
    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', finish);
    doc.addEventListener('pointercancel', onCancel);
  }

  function move(event) {
    if (event.pointerId !== drag.id) return;
    if (!drag.brushing && Math.abs(event.clientX - drag.x) < 6) return;
    drag.brushing = true;
    const end = drag.pct(event.clientX);
    const zx = Math.min(drag.start, end) + '%';
    const zw = Math.abs(end - drag.start) + '%';
    for (const b of brushes) {
      b.style.setProperty('--zx', zx);
      b.style.setProperty('--zw', zw);
      b.hidden = false;
    }
  }

  function finish(event) {
    if (event.pointerId !== drag.id) return;
    move(event);
    const { brushing, start, pct } = drag;
    cancel();
    if (!brushing) return;
    root.addEventListener('click', guardClick, true);
    // Release outside the panel can mean no click follows this pointerup.
    clickTimer = setTimeout(disarm, 0);
    changeRange(computeZoomWindow(range, start, pct(event.clientX)));
  }

  function doubleClick(event) {
    if (range?.isZoomed && findTrack(event.target, root)?.matches('.axis-t')) changeRange(null);
  }

  function keydown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (event.target !== doc.body && event.target !== doc && !root.contains(event.target)) return;
    cancel();
    if (range?.isZoomed) changeRange(null);
  }

  root.addEventListener('pointerdown', down);
  root.addEventListener('dblclick', doubleClick);
  doc.addEventListener?.('keydown', keydown);
  return {
    get dragging() { return Boolean(drag); },
    update(nextRange, nextBrush) {
      cancel();
      range = nextRange;
      brushes = Array.isArray(nextBrush) ? nextBrush.filter(Boolean) : (nextBrush ? [nextBrush] : []);
    },
    destroy() {
      cancel();
      disarm();
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('dblclick', doubleClick);
      doc.removeEventListener?.('keydown', keydown);
    },
  };
}
