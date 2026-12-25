// What the chop shop pays: about a third of what a vehicle costs new, less for damage and for the same kind over and over.
import { shapeOf } from './car.js';
export const CHOP = { car: 260, van: 500, truck: 600, muscle: 750 };
export const chopPrice = (c, times, sell, want) => Math.max(20, Math.round((c.police ? 700 : CHOP[c.mod]) * (0.35 + 0.65 * Math.max(0, c.hp) / shapeOf(c).hp) * (1 - 0.06 * c.ty.filter(Boolean).length) * Math.max(0.4, 0.88 ** times) * (1 + sell) * (want ? 2 : 1) / 5) * 5);
