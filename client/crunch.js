// The sound of a car hitting something, worked out sample by sample: a heavy thump, panels crumpling, bits falling.
// Nothing in it is a clear note. Anything that rings or slides in pitch up high sounds like a bird.
export function crunch(rate, out = new Float32Array(rate * 0.95 | 0), rnd = Math.random) {
  const N = out.length, T = 6.28318 / rate, tmp = new Float32Array(N);
  let ph = 0; for (let i = 0; i < N; i++) { const t = i / rate; ph += T * (44 + 60 * Math.exp(-t * 26)); out[i] = Math.sin(ph) * Math.exp(-t * 10) * Math.min(1, t * 700) * 1.1; } // the weight of it
  // crumpling: a burst of dull knocks, thick at first and then thinning out
  for (let k = 0; k < 95; k++) {
    const at = (k < 9 ? rnd() * 0.02 : 0.42 * rnd() ** 1.9) * rate | 0, len = (0.012 + rnd() * 0.05) * rate | 0, cut = 1 - Math.exp(-T * (260 + 1900 * rnd() ** 2)), a = (k < 9 ? 1.5 : 0.25 + rnd() * 0.75) * Math.exp(-at / rate * 4.5); let l = 0, h = 0;
    for (let j = 0; j < len && at + j < N; j++) { l += ((rnd() * 2 - 1) - l) * cut; h += (l - h) * T * 110; tmp[at + j] += (l - h) * a * (1 - j / len) ** 2 * Math.min(1, j / 12) * (0.35 / Math.sqrt(cut)); }
  }
  // sheet metal: noise through many short, clashing resonances, so there is a clang but no pitch
  for (let m = 0; m < 26; m++) { const f = 170 + 1500 * rnd() ** 1.5, r = Math.exp(-1 / (rate * (0.012 + rnd() * 0.04))), c = 2 * r * Math.cos(T * f), g = (1 - r) * 5; let a = 0, b = 0; for (let i = 0; i < N; i++) { const y = tmp[i] * g + c * a - r * r * b; b = a; a = y; out[i] += y * 0.32; } }
  for (let i = 0; i < N; i++) out[i] += tmp[i] * 0.85;
  // glass and trim landing: tiny dry ticks of noise
  for (let k = 0; k < 60; k++) { const at = (0.05 + 0.8 * rnd() ** 1.5) * rate | 0, len = (0.0015 + rnd() * 0.004) * rate | 0, a = 0.65 * rnd() * Math.exp(-at / rate * 2.6); let p = 0; for (let j = 0; j < len && at + j < N; j++) { const w = rnd() * 2 - 1; out[at + j] += (w - p) * a * (1 - j / len); p = w; } }
  let top = 0.001; for (let i = 0; i < N; i++) { out[i] = Math.tanh(out[i] * 1.5); top = Math.max(top, Math.abs(out[i])); } for (let i = 0; i < N; i++) out[i] *= 0.9 / top * Math.min(1, (N - i) / (rate * 0.12)); return out;
}
