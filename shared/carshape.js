// The exact shape of a car, for bullets and for drawing: painted shell, roof, pillars, wheels and glass.
// Everything is in the car's own space: x to its left, y up, z forward.
export const BELT = 0.96, ROOF = 1.47, XB = 0.77, XR = 0.62, F0 = 0.88, F1 = 0.3, B0 = -1.34, B1 = -0.86, MID = -0.36, WHEELS = [[0.765, 1.3], [-0.765, 1.3], [0.765, -1.28], [-0.765, -1.28]], ARCH = 0.46; // the wheels, tucked into round wells this big
export const PROFILE = [[-2.02, 0.36], [2.02, 0.36], [2.06, 0.66], [1.86, 0.86], [0.92, 0.94], [-1.4, 0.95], [-2.04, 0.88]], EDGE = 0.05, HALF = 0.87; // the shell is this outline, rounded off by EDGE
// where people sit: to the left, forward, how far they lean back, how far ahead their feet are
export const SEATS = [[0.37, 0.1, -0.25, 0.56], [-0.37, 0.1, -0.25, 0.56], [0.37, -0.62, -0.12, 0.3], [-0.37, -0.62, -0.12, 0.3]], HIP = 0.5, FLOOR = 0.47;
export const WHEEL = { x: 0.37, y: 1.03, z: 0.43, r: 0.165, tilt: 0.42, turns: 5 }; // the steering wheel, and how far it goes round for each radian at the tyres
// planes [nx, ny, nz, d]: inside is n.p <= d
const pl = (nx, ny, nz, px, py, pz, off = 0) => { const l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l, (nx * px + ny * py + nz * pz) / l + off]; };
const boxOf = (x0, x1, y0, y1, z0, z1) => [[1, 0, 0, x1], [-1, 0, 0, -x0], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, z1], [0, 0, -1, -z0]];
// Every kind of vehicle has one of these. hw, hl: half its width and length. wr: wheel radius. top, pull, grip: speed, power and hold on the road against a street car.
// big, small: what its trunk takes. eye, far: where the camera sits. cover: how tall it is to hide behind. solids: whatever else stops a bullet.
// A seat is [left, forward, lean, feet, hip, floor, open, facing]: open ones are out in the air, facing the way given.
function make(o) {
  const M = { wr: 0.34, ARCH: 0.46, top: 1, pull: 1, grip: 1, big: 5, small: 6, solids: [], eye: 1.9, far: 6.2, cover: 0, back: true, ...o }, { BELT, ROOF, XB, XR, F0, F1, B0, B1, MID, HALF } = M, H = ROOF - BELT;
  M.SHELL = [[1, 0, 0, HALF], [-1, 0, 0, HALF], ...M.PROFILE.map(([z, y], i) => { const [z1, y1] = M.PROFILE[(i + 1) % M.PROFILE.length]; return pl(0, -(z1 - z), y1 - y, 0, y, z, EDGE); })];
  M.CABIN = [pl(H, XB - XR, 0, XB, BELT, 0), pl(-H, XB - XR, 0, -XB, BELT, 0), pl(0, F0 - F1, H, 0, BELT, F0), pl(0, B1 - B0, -H, 0, BELT, B0), [0, 1, 0, ROOF], [0, -1, 0, -BELT + 0.02]];
  M.TOP = boxOf(-XR - 0.03, XR + 0.03, ROOF - 0.02, ROOF + 0.045, B1 - 0.03, F1 + 0.03); M.ENGINE = boxOf(...M.engine);
  M.PILLARS = []; for (const s of [-1, 1]) { M.PILLARS.push([s * XB, BELT, F0, s * XR, ROOF, F1, 0.03], [s * XB, BELT, B0, s * XR, ROOF, B1, 0.045]); if (M.post !== false) M.PILLARS.push([s * XB, BELT, MID, s * XR, ROOF, MID, 0.035]); }
  const f = M.SEATS[0][5]; M.ROOM = boxOf(-HALF + 0.15, HALF - 0.15, f - 0.05, BELT + 0.01, B0 + 0.09, F0 - 0.03); M.CHAIRS = M.SEATS.filter((q) => !q[6]).map(([u, v, , , h]) => boxOf(u - 0.24, u + 0.24, f - 0.07, h + 0.6, v - 0.42, v - 0.18)); M.boxes = M.solids.map((b) => boxOf(...b)); M.CORNERS = [[0.92, 0.3], [0.9, -0.62], [XR + 0.03, ROOF - 0.57]].flatMap(([x, y], i) => [[i < 2 ? x + M.hw - 0.92 : x, y], [i < 2 ? 0.92 - M.hw - x : -x, y]]); return M;
}
const seat = (u, v, lean, feet, hip, floor, open = 0, face = 0) => [u, v, lean, feet, hip, floor, open, face];
export const MODELS = {
  car: make({ name: 'car', hw: 0.92, hl: 2.15, h: 1.49, hp: 420, HALF, BELT, ROOF, XB, XR, F0, F1, B0, B1, MID, WHEELS, PROFILE, SEATS: SEATS.map((q, i) => seat(...q, HIP, FLOOR)), WHEEL, base: 2.7, engine: [-0.45, 0.45, 0.3, 0.84, 1.05, 1.95], hood: [1.0, 0.99], deck: [-1.45, 1] }),
  muscle: make({ name: 'muscle car', price: 2200, hw: 0.97, hl: 2.36, h: 1.42, hp: 680, top: 1.25, pull: 1.45, grip: 1.12, wr: 0.35, ARCH: 0.47, HALF: 0.92, BELT: 0.95, ROOF: 1.4, XB: 0.81, XR: 0.64, F0: 0.66, F1: 0.06, B0: -1.62, B1: -0.98, MID: -0.52, WHEELS: [[0.8, 1.45], [-0.8, 1.45], [0.8, -1.36], [-0.8, -1.36]],
    PROFILE: [[-2.2, 0.36], [2.24, 0.34], [2.28, 0.6], [2.22, 0.84], [0.7, 0.93], [-1.66, 0.95], [-2.27, 0.88]], SEATS: [seat(0.38, -0.1, -0.32, 0.6, 0.45, 0.43), seat(-0.38, -0.1, -0.32, 0.6, 0.45, 0.43), seat(0.36, -0.84, -0.16, 0.3, 0.47, 0.45), seat(-0.36, -0.84, -0.16, 0.3, 0.47, 0.45)], WHEEL: { x: 0.38, y: 0.99, z: 0.22, r: 0.16, tilt: 0.42, turns: 5 }, base: 2.81, engine: [-0.5, 0.5, 0.3, 0.84, 1.0, 2.05], hood: [0.72, 0.97], deck: [-1.7, 0.98] }),
  van: make({ name: 'van', price: 1500, hw: 1.0, hl: 2.65, h: 2.16, hp: 560, top: 0.86, pull: 0.82, grip: 0.9, wr: 0.36, ARCH: 0.48, big: 20, small: 24, eye: 2.65, far: 7.6, cover: 2.1, back: false, post: false, HALF: 0.98, BELT: 1.18, ROOF: 2.08, XB: 0.92, XR: 0.83, F0: 1.98, F1: 1.32, B0: 0.36, B1: 0.36, MID: 0.3, WHEELS: [[0.85, 1.72], [-0.85, 1.72], [0.85, -1.6], [-0.85, -1.6]],
    PROFILE: [[-2.55, 0.42], [2.5, 0.4], [2.57, 0.62], [2.5, 0.98], [2.0, 1.14], [-2.55, 1.14]], solids: [[-0.92, 0.92, 1.1, 2.1, -2.6, 0.36]], SEATS: [seat(0.44, 0.86, -0.16, 0.5, 0.86, 0.72), seat(-0.44, 0.86, -0.16, 0.5, 0.86, 0.72)], WHEEL: { x: 0.44, y: 1.34, z: 1.27, r: 0.185, tilt: 0.75, turns: 5 }, base: 3.32, engine: [-0.45, 0.45, 0.4, 0.95, 1.6, 2.4], hood: [2.1, 1.14], deck: [-9, 0] }),
  truck: make({ name: 'truck', price: 1800, hw: 1.0, hl: 2.95, h: 1.88, hp: 620, top: 0.95, pull: 1.0, grip: 0.95, wr: 0.4, ARCH: 0.53, big: 10, small: 12, eye: 2.45, far: 7.8, HALF: 0.97, BELT: 1.2, ROOF: 1.8, XB: 0.87, XR: 0.74, F0: 1.2, F1: 0.68, B0: -0.95, B1: -0.86, MID: 0.02, WHEELS: [[0.84, 1.98], [-0.84, 1.98], [0.84, -1.78], [-0.84, -1.78]],
    PROFILE: [[-0.92, 0.5], [2.8, 0.48], [2.86, 0.75], [2.8, 1.06], [1.24, 1.17], [-0.92, 1.17]], solids: [[-0.96, 0.96, 0.5, 0.74, -2.92, -0.97], [0.86, 0.97, 0.5, 1.2, -2.92, -0.97], [-0.97, -0.86, 0.5, 1.2, -2.92, -0.97], [-0.9, 0.9, 0.5, 1.2, -2.93, -2.85], [0.6, 0.86, 0.7, 0.95, -2.32, -1.24], [-0.86, -0.6, 0.7, 0.95, -2.32, -1.24]],
    SEATS: [seat(0.42, 0.42, -0.2, 0.5, 0.83, 0.72), seat(-0.42, 0.42, -0.2, 0.5, 0.83, 0.72), seat(0.42, -0.4, -0.12, 0.34, 0.83, 0.72), seat(-0.42, -0.4, -0.12, 0.34, 0.83, 0.72), seat(0.64, -1.33, -0.06, 0.4, 1.04, 0.81, 1, -Math.PI / 2), seat(-0.64, -1.33, -0.06, 0.4, 1.04, 0.81, 1, Math.PI / 2), seat(0.64, -1.98, -0.06, 0.4, 1.04, 0.81, 1, -Math.PI / 2), seat(-0.64, -1.98, -0.06, 0.4, 1.04, 0.81, 1, Math.PI / 2)], BED: 0.74, WHEEL: { x: 0.42, y: 1.31, z: 0.8, r: 0.18, tilt: 0.5, turns: 5 }, base: 3.76, engine: [-0.5, 0.5, 0.5, 1.0, 1.5, 2.6], hood: [1.3, 1.17], deck: [-1.0, 1.2] }),
};
// the front's: a jeep with nothing over it, a truck under canvas, and a half-track with sides that stop a rifle
MODELS.jeep = make({ name: 'jeep', sit: [1.52, 1.56], hw: 0.86, hl: 1.75, h: 1.2, hp: 360, top: 0.95, pull: 1.15, grip: 1.05, wr: 0.38, ARCH: 0.48, big: 2, small: 6, eye: 2.0, far: 6, cover: 0, back: false, post: false, open: true, HALF: 0.78, BELT: 0.86, ROOF: 0.88, XB: 0.7, XR: 0.68, F0: 0.62, F1: 0.6, B0: -1.2, B1: -1.18, MID: -0.3, WHEELS: [[0.7, 1.1], [-0.7, 1.1], [0.7, -1.05], [-0.7, -1.05]],
  PROFILE: [[-1.66, 0.42], [1.6, 0.42], [1.68, 0.6], [1.66, 0.9], [0.62, 0.95], [0.5, 0.72], [-1.66, 0.74]], SEATS: [seat(0.36, 0, -0.14, 0.52, 0.66, 0.5), seat(-0.36, 0, -0.14, 0.52, 0.66, 0.5), seat(0.36, -0.86, -0.08, 0.36, 0.7, 0.5), seat(-0.36, -0.86, -0.08, 0.36, 0.7, 0.5)], WHEEL: { x: 0.36, y: 1.16, z: 0.36, r: 0.18, tilt: 0.45, turns: 5 }, base: 2.15, engine: [-0.4, 0.4, 0.42, 0.86, 0.75, 1.5], hood: [0.66, 0.93], deck: [-9, 0] });
MODELS.lorry = { ...MODELS.van, name: 'supply truck', price: 0, hp: 620, front: 1 };
MODELS.track = make({ name: 'half-track', hw: 1.08, hl: 2.85, h: 1.95, hp: 1900, top: 0.6, pull: 0.8, grip: 1.3, wr: 0.42, ARCH: 0.5, big: 6, small: 12, eye: 2.6, far: 7.8, cover: 1.9, plate: true, HALF: 1.0, BELT: 1.24, ROOF: 1.84, XB: 0.94, XR: 0.9, F0: 1.1, F1: 0.98, B0: -0.3, B1: -0.3, MID: 0.1, WHEELS: [[0.86, 1.95], [-0.86, 1.95], [0.86, -1.7], [-0.86, -1.7]],
  PROFILE: [[-0.5, 0.5], [2.6, 0.48], [2.78, 0.72], [2.72, 1.12], [1.14, 1.22], [-0.5, 1.22]], solids: [[-1.02, 1.02, 0.5, 0.8, -2.8, -0.4], [0.93, 1.04, 0.5, 1.62, -2.8, -0.4], [-1.04, -0.93, 0.5, 1.62, -2.8, -0.4], [-1, 1, 0.5, 1.62, -2.83, -2.72]],
  SEATS: [seat(0.44, 0.36, -0.16, 0.5, 0.86, 0.74), seat(-0.44, 0.36, -0.16, 0.5, 0.86, 0.74), ...[-0.9, -1.5, -2.1].flatMap((z) => [seat(0.66, z, -0.06, 0.4, 1.12, 0.84, 1, -Math.PI / 2), seat(-0.66, z, -0.06, 0.4, 1.12, 0.84, 1, Math.PI / 2)])], BED: 0.8, WHEEL: { x: 0.44, y: 1.34, z: 0.76, r: 0.19, tilt: 0.5, turns: 5 }, base: 3.65, engine: [-0.5, 0.5, 0.55, 1.1, 1.4, 2.5], hood: [1.2, 1.2], deck: [-9, 0] });
// what a gang's garage sells, by the place each has in the list of keys
export const FLEET = ['muscle', 'muscle', 'truck', 'truck', 'van', 'van', 'muscle', 'truck'], STOCK = ['muscle', 'truck', 'van'];
export const shapeOf = (c) => MODELS[(c && c.mod) || 'car'];
const C = { t0: 0, t1: 0, n: null, k: -1 };
function clip(planes, P, Q) { // where a ray enters and leaves a solid with flat sides
  let t0 = -Infinity, t1 = Infinity, k = -1;
  for (let i = 0; i < planes.length; i++) { const p = planes[i], a = p[0] * P[0] + p[1] * P[1] + p[2] * P[2] - p[3], b = p[0] * Q[0] + p[1] * Q[1] + p[2] * Q[2]; if (Math.abs(b) < 1e-9) { if (a > 0) return false; continue; } const t = -a / b; if (b < 0) { if (t > t0) { t0 = t; k = i; } } else if (t < t1) t1 = t; if (t0 > t1) return false; }
  if (t1 <= 0) return false; C.t0 = t0; C.t1 = t1; C.k = k; C.n = k >= 0 ? planes[k] : null; return true;
}
// A car that has blown up has lost its glass and every door but the right rear one. A ray that comes in through one of those holes, at t0,
// goes on until it meets a seat, the floor or a side that is still there. Returns { t, n }, t being Infinity when it leaves again, or null when it met no hole.
const gap = (M, x, y, z) => z > M.B0 + 0.08 && z < M.F0 - 0.02 && (y > M.BELT - 0.04 || (y > M.SEATS[0][5] - 0.06 && Math.abs(x) > M.HALF - 0.16 && (x > 0 || z > M.MID)));
function hollow(M, P, Q, t0, far) {
  const on = (t, a) => P[a] + Q[a] * t; if (!gap(M, on(t0, 0), on(t0, 1), on(t0, 2)) || !clip(M.ROOM, P, Q) || C.t1 > far + 0.01) return null; const end = C.t1; let t = Infinity, n = null;
  for (const b of M.CHAIRS) if (clip(b, P, Q) && C.t0 > 0 && C.t0 < Math.min(t, end + 0.2)) { t = C.t0; n = C.n; } if (t < Infinity) return { t, n };
  if (gap(M, on(end, 0), on(end, 1), on(end, 2))) return { t, n }; const w = M.ROOM.find((q) => Math.abs(q[0] * on(end, 0) + q[1] * on(end, 1) + q[2] * on(end, 2) - q[3]) < 1e-6) || M.ROOM[3]; return { t: end, n: [-w[0], -w[1], -w[2]] };
}
function rod(P, Q, r) { // a pillar: the closest the ray comes to it
  const ux = r[3] - r[0], uy = r[4] - r[1], uz = r[5] - r[2], wx = P[0] - r[0], wy = P[1] - r[1], wz = P[2] - r[2], b = Q[0] * ux + Q[1] * uy + Q[2] * uz, c = ux * ux + uy * uy + uz * uz, d = Q[0] * wx + Q[1] * wy + Q[2] * wz, e = ux * wx + uy * wy + uz * wz, D = c - b * b; if (D < 1e-6) return -1;
  const s = (e - b * d) / D; if (s < 0 || s > 1) return -1; const t = b * s - d; return Math.hypot(wx + Q[0] * t - ux * s, wy + Q[1] * t - uy * s, wz + Q[2] * t - uz * s) < r[6] ? t - r[6] : -1;
}
// A ray against a car. t: where it meets it. glass: it met a window. soft: a rifle gets through there.
// end: the furthest it can possibly get. Nothing ever comes out of the other side of a car.
// wheel: which wheel stopped it, or -1. ty: the state of the tires, because a wheel that has come off stops nothing.
// bare: it has blown up, and there is no glass left in it.
export function rayCar(P, Q, ty = null, bare = false, M = MODELS.car) {
  const { WHEELS, wr, MID } = M;
  let wheel = -1, t = Infinity, out = 0, n = null, soft = true, glass = false, pane = -1, inside = false;
  const solid = (s) => { if (C.t0 <= 0) { inside = true; return; } if (C.t0 < t) { t = C.t0; n = C.n; soft = s; } };
  if (clip(M.SHELL, P, Q)) { const h = bare && C.t0 > 0 ? hollow(M, P, Q, C.t0, C.t1) : null; clip(M.SHELL, P, Q); if (!h) solid(true); else if (h.t < t) { t = h.t; n = h.n; soft = false; } out = C.t1; } if (clip(M.TOP, P, Q)) { solid(true); out = Math.max(out, C.t1); }
  for (const b of M.boxes) if (clip(b, P, Q)) { solid(true); out = Math.max(out, C.t1); }
  for (let w = 0; w < 4; w++) { if (ty && ty[w] === 3) continue; const [wx, wz] = WHEELS[w], a = Q[1] * Q[1] + Q[2] * Q[2], y = P[1] - wr, z = P[2] - wz, b = y * Q[1] + z * Q[2], q = b * b - a * (y * y + z * z - wr * wr); if (a < 1e-9 ? y * y + z * z > wr * wr : q <= 0) continue; let a0 = a < 1e-9 ? -Infinity : (-b - Math.sqrt(q)) / a, a1 = a < 1e-9 ? Infinity : (-b + Math.sqrt(q)) / a, nn = null; if (Math.abs(Q[0]) > 1e-9) { const x0 = (wx - 0.11 - P[0]) / Q[0], x1 = (wx + 0.11 - P[0]) / Q[0], lo = Math.min(x0, x1); if (lo > a0) { a0 = lo; nn = [-Math.sign(Q[0]), 0, 0]; } a1 = Math.min(a1, Math.max(x0, x1)); } else if (Math.abs(P[0] - wx) > 0.11) continue; if (a0 >= a1 || a0 <= 0 || a0 >= t + (nn ? 0.1 : -0.02)) continue; /* the side of a tire is seen through the open well */ t = a0; soft = false; wheel = w; n = nn || [0, (y + Q[1] * a0) / wr, (z + Q[2] * a0) / wr]; }
  if (clip(M.CABIN, P, Q)) {
    out = Math.max(out, C.t1); if (C.t0 <= 0) inside = true; const at = C.t0, side = C.k, nn = C.n; let post = -1; for (const r of M.PILLARS) { const p = rod(P, Q, r); if (p > 0 && p < t && (post < 0 || p < post)) post = p; }
    if (!bare && at > 0 && at < t - 0.002 && side < (M.back ? 4 : 3)) { if (post > 0 && post < at + 0.06) { wheel = -1; t = post; n = nn; soft = false; } else { wheel = -1; t = at; n = nn; glass = true; pane = side === 2 ? 0 : side === 3 ? 1 : (side ? 4 : 2) + (P[2] + Q[2] * at > MID ? 0 : 1); } }
    else if (post > 0 && post < t) { wheel = -1; t = post; n = nn || n; soft = false; }
  }
  if (inside || t === Infinity) return null; if (bare && !glass && wheel < 0 && Math.abs(n[0]) > 0.9 && Math.abs(Q[0]) > 0.15 && WHEELS.some(([, z]) => Math.hypot(P[2] + Q[2] * t - z, P[1] + Q[1] * t - wr) < M.ARCH - 0.04)) t += 0.22 / Math.abs(Q[0]); /* the back of an empty wheel well */ let end = Math.max(t, out); if (!glass && soft && clip(M.ENGINE, P, Q) && C.t0 > 0) end = Math.min(end, C.t0); return { t, end, glass, soft: glass || soft, pane, wheel, n: n || [0, 1, 0] };
}
// where somebody in a car holds a gun, from the middle of their seat. rel: where they aim, measured from the way the car points
export function seatGun(seat, rel, long, out, M = MODELS.car) {
  const S = M.SEATS[seat], up = S[4] - HIP, w = M.HALF - HALF, u = S[0], side = Math.sign(u), o = rel * side, c = Math.cos(rel), s = Math.sin(rel);
  if (o > -0.35 || o < -2.9) { out.x = side * ((long ? 0.66 : 0.86) + w - Math.abs(u)); out.y = 1.21 + up; out.z = 0.06 + 0.2 * c; out.window = true; } else { out.x = s * 0.26; out.y = 1.16 + up; out.z = 0.1 + 0.22 * c; out.window = false; }
  return out;
}
// Rolling over. The car turns about its long axis, resting on whichever corner is lowest; h is how high its middle then is.
export const PIVOT = 0.62, rollH = (r, M = MODELS.car) => { const s = Math.sin(r), c = Math.cos(r); let m = 0; for (const [x, y] of M.CORNERS) m = Math.max(m, -(x * s + y * c)); return m; };
