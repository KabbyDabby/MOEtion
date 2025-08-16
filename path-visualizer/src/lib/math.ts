import { type Vec2 } from "./types.ts";

export const TAU = Math.PI * 2;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const add = (a: Vec2, b: Vec2) => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2) => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Vec2, s: number) => ({ x: a.x * s, y: a.y * s });

export function headingDeg(rad: number) {
  let d = (rad * 180) / Math.PI;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}
export function normalizeAngle(rad: number) {
  let r = rad % TAU;
  if (r > Math.PI) r -= TAU;
  if (r <= -Math.PI) r += TAU;
  return r;
}
export function lerpAngle(a: number, b: number, t: number) {
  const d = normalizeAngle(b - a);
  return normalizeAngle(a + d * t);
}
export function uuid() {
  return Math.random().toString(36).slice(2, 10);
}