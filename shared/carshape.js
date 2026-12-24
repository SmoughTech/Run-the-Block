// The exact shape of a car, for bullets and for drawing: painted shell, roof, pillars, wheels and glass.
// Everything is in the car's own space: x to its left, y up, z forward.
export const BELT = 0.96, ROOF = 1.47, XB = 0.77, XR = 0.62, F0 = 0.88, F1 = 0.3, B0 = -1.34, B1 = -0.86, MID = -0.36, WHEELS = [[0.765, 1.3], [-0.765, 1.3], [0.765, -1.28], [-0.765, -1.28]], ARCH = 0.46; // the wheels, tucked into round wells this big
export const PROFILE = [[-2.02, 0.36], [2.02, 0.36], [2.06, 0.66], [1.86, 0.86], [0.92, 0.94], [-1.4, 0.95], [-2.04, 0.88]], EDGE = 0.05, HALF = 0.87; // the shell is this outline, rounded off by EDGE
// where people sit: to the left, forward, how far they lean back, how far ahead their feet are
export const SEATS = [[0.37, 0.1, -0.25, 0.56], [-0.37, 0.1, -0.25, 0.56], [0.37, -0.62, -0.12, 0.3], [-0.37, -0.62, -0.12, 0.3]], HIP = 0.5, FLOOR = 0.47;
export const WHEEL = { x: 0.37, y: 1.03, z: 0.43, r: 0.165, tilt: 0.42, turns: 5 }; // the steering wheel, and how far it goes round for each radian at the tyres
// planes [nx, ny, nz, d]: inside is n.p <= d
const pl = (nx, ny, nz, px, py, pz, off = 0) => { const l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l, (nx * px + ny * py + nz * pz) / l + off]; };
const SHELL = [[1, 0, 0, HALF], [-1, 0, 0, HALF], ...PROFILE.map(([z, y], i) => { const [z1, y1] = PROFILE[(i + 1) % PROFILE.length]; return pl(0, -(z1 - z), y1 - y, 0, y, z, EDGE); })];
const H = ROOF - BELT, CABIN = [pl(H, XB - XR, 0, XB, BELT, 0), pl(-H, XB - XR, 0, -XB, BELT, 0), pl(0, F0 - F1, H, 0, BELT, F0), pl(0, B1 - B0, -H, 0, BELT, B0), [0, 1, 0, ROOF], [0, -1, 0, -BELT + 0.02]];
const boxOf = (x0, x1, y0, y1, z0, z1) => [[1, 0, 0, x1], [-1, 0, 0, -x0], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, z1], [0, 0, -1, -z0]];
const TOP = boxOf(-XR - 0.03, XR + 0.03, ROOF - 0.02, ROOF + 0.045, B1 - 0.03, F1 + 0.03), ENGINE = boxOf(-0.45, 0.45, 0.3, 0.84, 1.05, 1.95);
const PILLARS = []; for (const s of [-1, 1]) PILLARS.push([s * XB, BELT, F0, s * XR, ROOF, F1, 0.03], [s * XB, BELT, B0, s * XR, ROOF, B1, 0.045], [s * XB, BELT, MID, s * XR, ROOF, MID, 0.035]);
const C = { t0: 0, t1: 0, n: null, k: -1 };
function clip(planes, P, Q) { // where a ray enters and leaves a solid with flat sides
  let t0 = -Infinity, t1 = Infinity, k = -1;
  for (let i = 0; i < planes.length; i++) { const p = planes[i], a = p[0] * P[0] + p[1] * P[1] + p[2] * P[2] - p[3], b = p[0] * Q[0] + p[1] * Q[1] + p[2] * Q[2]; if (Math.abs(b) < 1e-9) { if (a > 0) return false; continue; } const t = -a / b; if (b < 0) { if (t > t0) { t0 = t; k = i; } } else if (t < t1) t1 = t; if (t0 > t1) return false; }
  if (t1 <= 0) return false; C.t0 = t0; C.t1 = t1; C.k = k; C.n = k >= 0 ? planes[k] : null; return true;
}
// A car that has blown up has lost its glass and every door but the right rear one. A ray that comes in through one of those holes, at t0,
// goes on until it meets a seat, the floor or a side that is still there. Returns { t, n }, t being Infinity when it leaves again, or null when it met no hole.
const ROOM = boxOf(-0.72, 0.72, 0.42, 0.97, -1.25, 0.85), CHAIRS = [boxOf(0.13, 0.61, 0.4, 1.1, -0.32, -0.08), boxOf(-0.61, -0.13, 0.4, 1.1, -0.32, -0.08), boxOf(-0.65, 0.65, 0.4, 1.12, -0.95, -0.8)];
const gap = (x, y, z) => z > -1.26 && z < 0.86 && (y > 0.92 || (y > 0.41 && Math.abs(x) > 0.71 && (x > 0 || z > MID)));
function hollow(P, Q, t0, far) {
  const on = (t, a) => P[a] + Q[a] * t; if (!gap(on(t0, 0), on(t0, 1), on(t0, 2)) || !clip(ROOM, P, Q) || C.t1 > far + 0.01) return null; const end = C.t1; let t = Infinity, n = null;
  for (const b of CHAIRS) if (clip(b, P, Q) && C.t0 > 0 && C.t0 < Math.min(t, end + 0.2)) { t = C.t0; n = C.n; } if (t < Infinity) return { t, n };
  if (gap(on(end, 0), on(end, 1), on(end, 2))) return { t, n }; const w = ROOM.find((q) => Math.abs(q[0] * on(end, 0) + q[1] * on(end, 1) + q[2] * on(end, 2) - q[3]) < 1e-6) || ROOM[3]; return { t: end, n: [-w[0], -w[1], -w[2]] };
}
function rod(P, Q, r) { // a pillar: the closest the ray comes to it
  const ux = r[3] - r[0], uy = r[4] - r[1], uz = r[5] - r[2], wx = P[0] - r[0], wy = P[1] - r[1], wz = P[2] - r[2], b = Q[0] * ux + Q[1] * uy + Q[2] * uz, c = ux * ux + uy * uy + uz * uz, d = Q[0] * wx + Q[1] * wy + Q[2] * wz, e = ux * wx + uy * wy + uz * wz, D = c - b * b; if (D < 1e-6) return -1;
  const s = (e - b * d) / D; if (s < 0 || s > 1) return -1; const t = b * s - d; return Math.hypot(wx + Q[0] * t - ux * s, wy + Q[1] * t - uy * s, wz + Q[2] * t - uz * s) < r[6] ? t - r[6] : -1;
}
// A ray against a car. t: where it meets it. glass: it met a window. soft: a rifle gets through there.
// end: the furthest it can possibly get. Nothing ever comes out of the other side of a car.
// wheel: which wheel stopped it, or -1. ty: the state of the tires, because a wheel that has come off stops nothing.
// bare: it has blown up, and there is no glass left in it.
export function rayCar(P, Q, ty = null, bare = false) {
  let wheel = -1, t = Infinity, out = 0, n = null, soft = true, glass = false, pane = -1, inside = false;
  const solid = (s) => { if (C.t0 <= 0) { inside = true; return; } if (C.t0 < t) { t = C.t0; n = C.n; soft = s; } };
  if (clip(SHELL, P, Q)) { const h = bare && C.t0 > 0 ? hollow(P, Q, C.t0, C.t1) : null; clip(SHELL, P, Q); if (!h) solid(true); else if (h.t < t) { t = h.t; n = h.n; soft = false; } out = C.t1; } if (clip(TOP, P, Q)) { solid(true); out = Math.max(out, C.t1); }
  for (let w = 0; w < 4; w++) { if (ty && ty[w] === 3) continue; const [wx, wz] = WHEELS[w], a = Q[1] * Q[1] + Q[2] * Q[2], y = P[1] - 0.34, z = P[2] - wz, b = y * Q[1] + z * Q[2], q = b * b - a * (y * y + z * z - 0.1156); if (a < 1e-9 ? y * y + z * z > 0.1156 : q <= 0) continue; let a0 = a < 1e-9 ? -Infinity : (-b - Math.sqrt(q)) / a, a1 = a < 1e-9 ? Infinity : (-b + Math.sqrt(q)) / a, nn = null; if (Math.abs(Q[0]) > 1e-9) { const x0 = (wx - 0.11 - P[0]) / Q[0], x1 = (wx + 0.11 - P[0]) / Q[0], lo = Math.min(x0, x1); if (lo > a0) { a0 = lo; nn = [-Math.sign(Q[0]), 0, 0]; } a1 = Math.min(a1, Math.max(x0, x1)); } else if (Math.abs(P[0] - wx) > 0.11) continue; if (a0 >= a1 || a0 <= 0 || a0 >= t + (nn ? 0.1 : -0.02)) continue; /* the side of a tire is seen through the open well */ t = a0; soft = false; wheel = w; n = nn || [0, (y + Q[1] * a0) / 0.34, (z + Q[2] * a0) / 0.34]; }
  if (clip(CABIN, P, Q)) {
    out = Math.max(out, C.t1); if (C.t0 <= 0) inside = true; const at = C.t0, side = C.k, nn = C.n; let post = -1; for (const r of PILLARS) { const p = rod(P, Q, r); if (p > 0 && p < t && (post < 0 || p < post)) post = p; }
    if (!bare && at > 0 && at < t - 0.002 && side < 4) { if (post > 0 && post < at + 0.06) { wheel = -1; t = post; n = nn; soft = false; } else { wheel = -1; t = at; n = nn; glass = true; pane = side === 2 ? 0 : side === 3 ? 1 : (side ? 4 : 2) + (P[2] + Q[2] * at > MID ? 0 : 1); } }
    else if (post > 0 && post < t) { wheel = -1; t = post; n = nn || n; soft = false; }
  }
  if (inside || t === Infinity) return null; if (bare && !glass && wheel < 0 && Math.abs(n[0]) > 0.9 && Math.abs(Q[0]) > 0.15 && WHEELS.some(([, z]) => Math.hypot(P[2] + Q[2] * t - z, P[1] + Q[1] * t - 0.34) < ARCH - 0.04)) t += 0.22 / Math.abs(Q[0]); /* the back of an empty wheel well */ let end = Math.max(t, out); if (!glass && soft && clip(ENGINE, P, Q) && C.t0 > 0) end = Math.min(end, C.t0); return { t, end, glass, soft: glass || soft, pane, wheel, n: n || [0, 1, 0] };
}
// where somebody in a car holds a gun, from the middle of their seat. rel: where they aim, measured from the way the car points
export function seatGun(seat, rel, long, out) {
  const u = SEATS[seat][0], side = Math.sign(u), o = rel * side, c = Math.cos(rel), s = Math.sin(rel);
  if (o > -0.35 || o < -2.9) { out.x = side * ((long ? 0.66 : 0.86) - Math.abs(u)); out.y = 1.21; out.z = 0.06 + 0.2 * c; out.window = true; } else { out.x = s * 0.26; out.y = 1.16; out.z = 0.1 + 0.22 * c; out.window = false; }
  return out;
}
// Rolling over. The car turns about its long axis, resting on whichever corner is lowest; h is how high its middle then is.
const CORNERS = [[0.9, -0.62], [-0.9, -0.62], [0.65, 0.9], [-0.65, 0.9], [0.92, 0.3], [-0.92, 0.3]];
export const PIVOT = 0.62, rollH = (r) => { const s = Math.sin(r), c = Math.cos(r); let m = 0; for (const [x, y] of CORNERS) m = Math.max(m, -(x * s + y * c)); return m; };
