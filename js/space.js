// Wall millimetres <-> world metres. The wall's paint surface sits at z = 0. How big the painted wall is and how high
// it hangs depend on the wall size and the place, so these are set once those are known.
export const WALLS = { small: [1920, 1200], full: [3840, 2400], mural: [5760, 3600] };
export let MM_W = 3840, MM_H = 2400, WALL_Y = 1.5; export const GROUND = 0;
export const setWall = n => { [MM_W, MM_H] = WALLS[n] || WALLS.full; };
// low = height of the wall's bottom edge for a full wall; a small panel hangs at chest height instead
export const setBase = low => { WALL_Y = Math.max(low + MM_H / 2000, low + 1.02); };
export const toWorld = (v, mx, my, mz = 0) => v.set((mx - MM_W / 2) / 1000, (my - MM_H / 2) / 1000 + WALL_Y, mz / 1000);
export const toMM = p => [p.x * 1000 + MM_W / 2, (p.y - WALL_Y) * 1000 + MM_H / 2];
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
