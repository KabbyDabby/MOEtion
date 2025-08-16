import { type Vec2 } from "./types.ts";
import { dist, mul, sub } from "./math.ts";

function basisQuintic(t: number) {
  const t2 = t * t,
    t3 = t2 * t,
    t4 = t3 * t,
    t5 = t4 * t;
  const h00 = 1 - 10 * t3 + 15 * t4 - 6 * t5;
  const h10 = t - 6 * t3 + 8 * t4 - 3 * t5;
  const h20 = 0.5 * t2 - 1.5 * t3 + 1.5 * t4 - 0.5 * t5;
  const h01 = 10 * t3 - 15 * t4 + 6 * t5;
  const h11 = -4 * t3 + 7 * t4 - 3 * t5;
  const h21 = 0.5 * t3 - t4 + 0.5 * t5;
  return { h00, h10, h20, h01, h11, h21 };
}

function sampleSegment(
  p0: Vec2,
  p1: Vec2,
  d0: Vec2,
  d1: Vec2,
  dd0: Vec2,
  dd1: Vec2,
  steps: number,
) {
  const out: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const { h00, h10, h20, h01, h11, h21 } = basisQuintic(t);
    out.push({
      x:
        h00 * p0.x +
        h10 * d0.x +
        h20 * dd0.x +
        h01 * p1.x +
        h11 * d1.x +
        h21 * dd1.x,
      y:
        h00 * p0.y +
        h10 * d0.y +
        h20 * dd0.y +
        h01 * p1.y +
        h11 * d1.y +
        h21 * dd1.y,
    });
  }
  return out;
}

function centripetalParams(points: Vec2[], alpha = 0.5) {
  const t = [0];
  for (let i = 1; i < points.length; i++) {
    const ds = dist(points[i], points[i - 1]);
    t.push(t[i - 1] + Math.pow(ds, alpha));
  }
  return t;
}
function estimateD(points: Vec2[], t: number[]) {
  const n = points.length,
    d = new Array<Vec2>(n);
  for (let i = 0; i < n; i++) {
    if (i === 0)
      d[i] = mul(sub(points[1], points[0]), 1 / Math.max(1e-9, t[1] - t[0]));
    else if (i === n - 1)
      d[i] = mul(
        sub(points[n - 1], points[n - 2]),
        1 / Math.max(1e-9, t[n - 1] - t[n - 2]),
      );
    else
      d[i] = mul(
        sub(points[i + 1], points[i - 1]),
        1 / Math.max(1e-9, t[i + 1] - t[i - 1]),
      );
  }
  return d;
}
function estimateDD(points: Vec2[], t: number[]) {
  const n = points.length,
    dd = new Array<Vec2>(n).fill({ x: 0, y: 0 });
  for (let i = 1; i < n - 1; i++) {
    const dt1 = Math.max(1e-9, t[i] - t[i - 1]);
    const dt2 = Math.max(1e-9, t[i + 1] - t[i]);
    const v1 = mul(sub(points[i], points[i - 1]), 1 / dt1);
    const v2 = mul(sub(points[i + 1], points[i]), 1 / dt2);
    const sec = mul(sub(v2, v1), 2 / (dt1 + dt2));
    dd[i] = sec;
  }
  dd[0] = { x: 0, y: 0 };
  dd[n - 1] = { x: 0, y: 0 };
  return dd;
}

export function sampleQuinticPolyline(
  points: Vec2[],
  density = 64,
  tension = 0.85,
) {
  if (points.length <= 1) return points.slice();
  const t = centripetalParams(points, 0.5);
  const d = estimateD(points, t);
  const dd = estimateDD(points, t);
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dt = Math.max(1e-6, t[i + 1] - t[i]);
    const m0 = mul(d[i], dt * tension);
    const m1 = mul(d[i + 1], dt * tension);
    const a0 = mul(dd[i], dt * dt * tension);
    const a1 = mul(dd[i + 1], dt * dt * tension);
    const seg = sampleSegment(
      points[i],
      points[i + 1],
      m0,
      m1,
      a0,
      a1,
      density,
    );
    if (i > 0) seg.shift();
    out.push(...seg);
  }
  return out;
}