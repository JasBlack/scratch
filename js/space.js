// Wall millimetres <-> world metres. The wall's paint surface sits at z = 0, its middle at eye height.
export const MM_W = 1920, MM_H = 1200, WALL_Y = 1.32, GROUND = 0;
export const toWorld = (v, mx, my, mz = 0) => v.set((mx - MM_W / 2) / 1000, (my - MM_H / 2) / 1000 + WALL_Y, mz / 1000);
export const toMM = p => [p.x * 1000 + MM_W / 2, (p.y - WALL_Y) * 1000 + MM_H / 2];
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
