"use strict";

const Statistics = (() => {
  const sum = values => values.reduce((total, value) => total + value, 0);
  const normal = (random = Math.random) =>
    Math.sqrt(-2 * Math.log1p(-random())) * Math.cos(2 * Math.PI * random());

  function generateT(df, random = Math.random) {
    const z = normal(random);
    const values = Array.from({ length: df }, () => normal(random));
    const u = sum(values.map(value => value ** 2));
    const statistic = z / Math.sqrt(u / df);
    return { z, values, u, statistic: Number.isFinite(statistic) ? statistic : null };
  }

  function trial(config, paired, random = Math.random) {
    const { meanA, meanB, varianceA, varianceB, nA, nB, rho } = config;
    const sdA = Math.sqrt(varianceA);
    const sdB = Math.sqrt(varianceB);
    const a = [], b = [], differences = [];
    if (paired) {
      const scale = Math.sqrt(1 - rho ** 2);
      for (let i = 0; i < nA; i++) {
        const z1 = normal(random);
        const z2 = normal(random);
        a.push(meanA + sdA * z1);
        b.push(meanB + sdB * (rho * z1 + scale * z2));
        differences.push(b[i] - a[i]);
      }
    } else {
      for (let i = 0; i < nA; i++) a.push(meanA + sdA * normal(random));
      for (let i = 0; i < nB; i++) b.push(meanB + sdB * normal(random));
    }
    const averageA = sum(a) / nA;
    const averageB = sum(b) / (paired ? nA : nB);
    const difference = paired ? sum(differences) / nA : averageB - averageA;
    const squares = paired ? sum(differences.map(d => (d - difference) ** 2)) : null;
    const variance = paired ? squares / (nA - 1) : null;
    const sd = paired ? Math.sqrt(variance) : null;
    const se = paired ? sd / Math.sqrt(nA) : Math.sqrt(varianceA / nA + varianceB / nB);
    const statistic = difference / se;
    return { a, b, differences, averageA, averageB, difference, squares, variance, sd, se,
      statistic: se > 0 && Number.isFinite(statistic) ? statistic : null };
  }

  function differencePopulation({ meanA, meanB, varianceA, varianceB, rho }) {
    // Algebraically equivalent form that avoids cancellation for similar variances.
    const sdA = Math.sqrt(varianceA), sdB = Math.sqrt(varianceB);
    return { mean: meanB - meanA, variance: (sdA - sdB) ** 2 + 2 * (1 - rho) * sdA * sdB };
  }

  const halfGamma = [Infinity, Math.log(Math.PI) / 2, 0];
  function logGammaHalf(twiceShape) {
    for (let i = halfGamma.length; i <= twiceShape; i++) {
      halfGamma[i] = halfGamma[i - 2] + Math.log((i - 2) / 2);
    }
    return halfGamma[twiceShape];
  }

  const normalDensity = x => Math.exp(-(x ** 2) / 2) / Math.sqrt(2 * Math.PI);

  function tDensity(x, df) {
    const scale = logGammaHalf(df + 1) - logGammaHalf(df) - Math.log(df * Math.PI) / 2;
    return Math.exp(scale - (df + 1) / 2 * Math.log1p(x ** 2 / df));
  }

  // Q(1/2, x²/2) gives the two-sided standard normal probability.
  function normalP(x) {
    const z = x ** 2 / 2;
    if (z === 0) return 1;
    if (z === Infinity) return 0;
    const factor = Math.exp(0.5 * Math.log(z) - z - logGammaHalf(1));
    if (z < 1.5) {
      let term = 2, total = term;
      for (let k = 1; k < 1000; k++) {
        term *= z / (0.5 + k);
        total += term;
        if (term < total * 1e-15) break;
      }
      return 1 - factor * total;
    }
    let b = z + 0.5, c = 1e300, d = 1 / b, h = d;
    for (let k = 1; k < 1000; k++) {
      const coefficient = k * (0.5 - k);
      b += 2;
      d = 1 / (b + coefficient * d);
      c = b + coefficient / c;
      const ratio = c * d;
      h *= ratio;
      if (Math.abs(ratio - 1) < 1e-15) break;
    }
    return factor * h;
  }

  // Modified Lentz evaluation of the incomplete beta continued fraction.
  function betaFraction(x, a, b) {
    const nonzero = value => Math.abs(value) < 1e-300 ? 1e-300 : value;
    let c = 1, d = 1 / nonzero(1 - (a + b) * x / (a + 1)), h = d;
    function step(coefficient) {
      d = 1 / nonzero(1 + coefficient * d);
      c = nonzero(1 + coefficient / c);
      const ratio = c * d;
      h *= ratio;
      return ratio;
    }
    for (let m = 1; m <= 300; m++) {
      const k = a + 2 * m;
      step(m * (b - m) * x / ((k - 1) * k));
      const ratio = step(-(a + m) * (a + b + m) * x / (k * (k + 1)));
      if (Math.abs(ratio - 1) < 1e-15) break;
    }
    return h;
  }

  function tP(t, df) {
    const ratio = t ** 2 / df;
    if (ratio === 0) return 1;
    if (ratio === Infinity) return 0;
    const x = 1 / (1 + ratio), y = ratio / (1 + ratio), a = df / 2;
    const factor = Math.exp(logGammaHalf(df + 1) - logGammaHalf(df) - logGammaHalf(1)
      - a * Math.log1p(ratio) + 0.5 * Math.log(y));
    return x < (a + 1) / (a + 2.5)
      ? factor * betaFraction(x, a, 0.5) / a
      : 1 - factor * betaFraction(y, 0.5, a) / 0.5;
  }

  function critical(alpha, p) {
    let low = 0, high = 1;
    while (p(high) > alpha) high *= 2;
    for (let i = 0; i < 55; i++) {
      const midpoint = (low + high) / 2;
      if (p(midpoint) > alpha) low = midpoint;
      else high = midpoint;
    }
    return high;
  }

  return { normalDensity, tDensity, normalP, tP, critical, trial, generateT, differencePopulation };
})();
