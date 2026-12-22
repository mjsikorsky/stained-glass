// Where things stand in the hall (metres). The nave runs along z; the rose wall is at the -z end.
export const HALL = { HALF: 6.0, Z1: -14.0, Z0: 12.0, backZ: 12.4, BAYS: [5.8, 1.4, -3.0, -7.4, -11.8], glassX: 6.4, roseZ: -14.4, rose: [0, 10.5], roseR: 3.2 };
export const sat = (x) => Math.min(1, Math.max(0, x));
export const ease = (x) => { const t = sat(x); return t * t * (3 - 2 * t); };
