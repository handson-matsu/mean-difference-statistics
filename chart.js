"use strict";

const Charts = (() => {
  const colors = { blue: "#235dc1", teal: "#15796f", purple: "#6a48a3", red: "#ad354b", bars: "#b4d7ed" };
  const format = (value, digits = 3) => {
    if (value === null || !Number.isFinite(value)) return "—";
    const magnitude = Math.abs(value);
    if (magnitude && (magnitude < 10 ** -digits || magnitude >= 1e6)) return value.toExponential(2);
    return Number(value.toFixed(digits)).toString().replace("-", "−");
  };

  function frame({ label, xLabel, yLabel, xMin, xMax, yMin, yMax, xTicks, width = 560, height = 222, draw }) {
    const left = 56, right = width - 26, top = 23, bottom = height - 49;
    const x = value => left + (value - xMin) / (xMax - xMin) * (right - left);
    const y = value => bottom - (value - yMin) / (yMax - yMin) * (bottom - top);
    const ticks = (min, max, count) => Array.from({ length: count }, (_, i) => min + (max - min) * i / (count - 1));
    const grid = ticks(yMin, yMax, 4).map(value =>
      `<path class="grid" d="M${left},${y(value)}H${right}"/><text x="${left - 7}" y="${y(value) + 4}" text-anchor="end">${format(value, 2)}</text>`).join("");
    const labels = (xTicks ?? ticks(xMin, xMax, 5).map(value => [value, format(value, 2)])).map(([value, text]) =>
      `<path class="axis" d="M${x(value)},${bottom}v4"/><text x="${x(value)}" y="${bottom + 20}" text-anchor="middle">${text}</text>`).join("");
    return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">
      <text class="axis-label" x="4" y="14">${yLabel}</text>${grid}
      ${draw({ x, y, top, bottom })}
      <path class="axis" fill="none" d="M${left},${top}V${bottom}H${right}"/>${labels}
      <text class="axis-label" x="${(left + right) / 2}" y="${height - 5}" text-anchor="middle">${xLabel}</text>
    </svg>`;
  }

  function history(limit) {
    const count = Math.min(160, Math.max(30, Math.ceil(limit * 5)));
    return { min: -limit, max: limit, width: 2 * limit / count, bins: Array(count).fill(0),
      total: 0, invalid: 0, rejected: 0, below: 0, above: 0, latest: null };
  }

  function record(data, value, cutoff = Infinity) {
    data.total++;
    data.latest = value;
    if (value === null) {
      data.invalid++;
      return;
    }
    if (Math.abs(value) >= cutoff) data.rejected++;
    if (value < data.min) data.below++;
    else if (value > data.max) data.above++;
    else data.bins[Math.min(data.bins.length - 1, Math.floor((value - data.min) / data.width))]++;
  }

  function sampleCurve(curve, low, high, x, y, steps = 320) {
    const grid = Array.from({ length: steps + 1 }, (_, i) => low + (high - low) * i / steps);
    // Include narrow population peaks and the mode of reference distributions.
    if (curve.center > low && curve.center < high) grid.push(curve.center);
    if (curve.spread) {
      for (let i = -36; i <= 36; i++) {
        const value = curve.center + i * curve.spread / 6;
        if (value > low && value < high) grid.push(value);
      }
    }
    return grid.sort((a, b) => a - b).map(value => [x(value), y(curve.fn(value))]);
  }

  function density({ min, max, curves = [], histogram, latest = null, cutoff, xLabel, label }) {
    const valid = histogram ? histogram.total - histogram.invalid : 0;
    const bars = valid ? histogram.bins.map(count => count / (valid * histogram.width)) : [];
    const peak = Math.max(0, ...bars, ...curves.map(curve => curve.fn(curve.center ?? 0)));
    return frame({ label, xLabel, yLabel: "確率密度", xMin: min, xMax: max, yMin: 0, yMax: peak * 1.14 || 1,
      draw({ x, y, bottom, top }) {
        const path = (curve, low, high) => sampleCurve(curve, low, high, x, y).map(point => point.join(",")).join(" L");
        const tails = cutoff === undefined ? "" : [[min, -cutoff], [cutoff, max]].map(([low, high]) =>
          `<path fill="#f5ced4" d="M${x(low)},${bottom} L${path(curves[0], low, high)} L${x(high)},${bottom} Z"/>`).join("");
        const columns = bars.map((value, i) =>
          `<rect x="${x(min + i * histogram.width)}" y="${y(value)}" width="${Math.max(0, x(min + histogram.width) - x(min) - .6)}" height="${bottom - y(value)}" fill="${colors.bars}"/>`).join("");
        const lines = curves.map(curve =>
          `<path d="M${path(curve, min, max)}" fill="none" stroke="${curve.color}" stroke-width="2.4" ${curve.dash ? 'stroke-dasharray="6 4"' : ""}/>`).join("");
        const critical = cutoff === undefined ? "" : [-cutoff, cutoff].map(value =>
          `<path d="M${x(value)},${top + 13}V${bottom}" stroke="${colors.red}" stroke-dasharray="4 4"/>
            <text class="critical-label" x="${x(value)}" y="${top + 9}" text-anchor="middle">${format(value)}</text>`).join("");
        const position = x(Math.max(min, Math.min(max, latest)));
        const marker = latest === null ? "" :
          `<path d="M${position},${top + 16}V${bottom}" stroke="${colors.purple}" stroke-width="2"/>
            <path d="M${position - 5},${top + 16}h10l-5,8z" fill="${colors.purple}"/>`;
        return tails + columns + lines + critical + marker;
      } });
  }

  function normalCurve(center, variance, color) {
    const spread = Math.sqrt(variance);
    return { center, spread, color, fn: x => Statistics.normalDensity((x - center) / spread) / spread };
  }

  function population(curves, xLabel, label) {
    const min = Math.min(...curves.map(curve => curve.center - 4 * curve.spread));
    const max = Math.max(...curves.map(curve => curve.center + 4 * curve.spread));
    return density({ min, max, curves, xLabel, label });
  }

  function pairedPlot(a, b, connected) {
    const min = Math.min(...a, ...b), max = Math.max(...a, ...b);
    const pad = (max - min) * .08 || Math.max(1, Math.abs(min) * .08);
    return frame({ width: 320, height: 192, label: connected ? "各対象者の測定前後を線で結んだ図" : "測定前Aと測定後Bの散布図",
      xLabel: connected ? "測定時点" : "測定前 A", yLabel: connected ? "測定値" : "測定後 B",
      xMin: connected ? 0 : min - pad, xMax: connected ? 1 : max + pad,
      yMin: min - pad, yMax: max + pad, xTicks: connected ? [[.2, "A"], [.8, "B"]] : undefined,
      draw({ x, y }) {
        if (connected) return a.map((value, i) =>
          `<path d="M${x(.2)},${y(value)}L${x(.8)},${y(b[i])}" stroke="${colors.teal}" opacity=".46"/>
            <circle cx="${x(.2)}" cy="${y(value)}" r="2.4" fill="${colors.teal}"/>
            <circle cx="${x(.8)}" cy="${y(b[i])}" r="2.4" fill="${colors.blue}"/>`).join("");
        return a.map((value, i) =>
          `<circle cx="${x(value)}" cy="${y(b[i])}" r="3.4" fill="${colors.teal}" opacity=".78"/>`).join("");
      } });
  }

  function differences(values) {
    const low = Math.min(...values), high = Math.max(...values);
    const pad = (high - low) * .06 || Math.max(1, Math.abs(low) * .06);
    const min = low - pad, max = high + pad;
    const bins = Array(Math.min(24, Math.max(6, Math.ceil(Math.sqrt(values.length))))).fill(0);
    const width = (max - min) / bins.length;
    values.forEach(value => bins[Math.floor((value - min) / width)]++);
    return density({ min, max, histogram: { bins, width, total: values.length, invalid: 0 },
      xLabel: "差 D（B − A）", label: "標本の差のヒストグラム" });
  }

  return { colors, format, history, record, density, normalCurve, population, pairedPlot, differences };
})();
