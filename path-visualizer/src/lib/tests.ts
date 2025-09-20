import { type Path, type Segment, type TestResult, type Vec2 } from "./types.ts";
import { enforceContinuity } from "./model.ts";
import { sampleQuinticPolyline } from "./splines.ts";
import { normalizeAngle } from "./math.ts";
import { buildCompositePath, headingAtS, makeProfile } from "./sim.ts";

function nearlyEqual(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}
function nearlyEqualVec(a: Vec2, b: Vec2, eps = 1e-6) {
  return nearlyEqual(a.x, b.x, eps) && nearlyEqual(a.y, b.y, eps);
}
function pointLineDistance(p: Vec2, a: Vec2, b: Vec2) {
  const ab = { x: b.x - a.x, y: b.y - a.y },
    ap = { x: p.x - a.x, y: p.y - a.y };
  const L2 = ab.x * ab.x + ab.y * ab.y || 1e-9;
  const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y) / L2));
  const proj = { x: a.x + t * ab.x, y: a.y + t * ab.y };
  return Math.hypot(p.x - proj.x, p.y - proj.y);
}
function hasNaN(pts: Vec2[]) {
  return pts.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y));
}

export function runDevTests(): TestResult[] {
  const results: TestResult[] = [];

  try {
    const pts: Vec2[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ];
    const s = sampleQuinticPolyline(pts, 10, 0.9);
    results.push({
      name: "two-point endpoints",
      ok:
        nearlyEqualVec(s[0], pts[0]) && nearlyEqualVec(s[s.length - 1], pts[1]),
    });
  } catch (e: any) {
    results.push({
      name: "two-point endpoints",
      ok: false,
      details: String(e),
    });
  }

  try {
    const pts: Vec2[] = [
      { x: 0, y: 0 },
      { x: 5, y: 10 },
      { x: 10, y: 10 },
    ];
    const s = sampleQuinticPolyline(pts, 20, 0.85);
    const mid = s[Math.floor(s.length / 2)];
    const dev = pointLineDistance(mid, pts[0], pts[2]);
    results.push({
      name: "three-point has curvature",
      ok: dev > 1e-3,
      details: `dev=${dev.toFixed(4)}`,
    });
  } catch (e: any) {
    results.push({
      name: "three-point has curvature",
      ok: false,
      details: String(e),
    });
  }

  try {
    const pts: Vec2[] = [
      { x: -5, y: -5 },
      { x: 0, y: 5 },
      { x: 10, y: 7 },
    ];
    const s = sampleQuinticPolyline(pts, 32, 0.8);
    const dup = s.some((p, i) => i > 0 && nearlyEqualVec(p, s[i - 1]));
    results.push({ name: "no duplicate adjacent samples", ok: !dup });
  } catch (e: any) {
    results.push({
      name: "no duplicate adjacent samples",
      ok: false,
      details: String(e),
    });
  }

  try {
    const pts: Vec2[] = [
      { x: 0, y: 0 },
      { x: 10, y: 5 },
      { x: 20, y: 0 },
    ];
    const s = sampleQuinticPolyline(pts, 48, 0.9);
    results.push({ name: "no NaN samples", ok: !hasNaN(s) });
  } catch (e: any) {
    results.push({ name: "no NaN samples", ok: false, details: String(e) });
  }

  try {
    const { T, sOfT } = makeProfile(10, 100, 50, 50);
    const sEnd = sOfT(T);
    results.push({
      name: "profile reaches end",
      ok: nearlyEqual(sEnd, 10, 1e-3),
    });
  } catch (e: any) {
    results.push({
      name: "profile reaches end",
      ok: false,
      details: String(e),
    });
  }

  try {
    const pathTest: Path = {
      id: "p",
      name: "t",
      segments: [
        {
          id: "s",
          type: "move",
          start: { x: 0, y: 0, theta: Math.PI / 4 },
          end: { x: 20, y: 0, theta: Math.PI / 2 },
          intermediates: [],
          turnFraction: 1.0,
        },
      ],
    };
    const built = buildCompositePath(pathTest, 0.9, 60, 120);
    const h0 = headingAtS(built, 0);
    const delta = Math.abs(
      normalizeAngle(h0 - pathTest.segments[0].start.theta),
    );
    results.push({
      name: "heading starts at start theta",
      ok: delta < 1e-6,
      details: `h0=${h0.toFixed(3)}`,
    });
  } catch (e: any) {
    results.push({
      name: "heading starts at start theta",
      ok: false,
      details: String(e),
    });
  }

  try {
    const seg: Segment = {
      id: "s1",
      type: "move",
      start: { x: 0, y: 0, theta: 0 },
      end: { x: 100, y: 0, theta: Math.PI / 2 },
      intermediates: [],
      turnFraction: 0.3,
    };
    const built = buildCompositePath(
      { id: "p", name: "t", segments: [seg] },
      0.9,
      60,
      120,
    );
    const sAfter = built.segs[0].startS + built.segs[0].length * 0.8;
    const h = headingAtS(built, sAfter);
    const ok = Math.abs(normalizeAngle(h - seg.end.theta)) < 1e-6;
    results.push({ name: "heading freezes after turnFraction", ok });
  } catch (e: any) {
    results.push({
      name: "heading freezes after turnFraction",
      ok: false,
      details: String(e),
    });
  }

  try {
    const a: Segment = {
      id: "a",
      type: "move",
      start: { x: 0, y: 0, theta: 0 },
      end: { x: 10, y: 0, theta: 0 },
      intermediates: [],
      turnFraction: 1,
    };
    const b: Segment = {
      id: "b",
      type: "move",
      start: { x: 999, y: 999, theta: 1 },
      end: { x: 20, y: 5, theta: 1 },
      intermediates: [],
      turnFraction: 1,
    };
    const p = enforceContinuity({ id: "p", name: "t", segments: [a, b] });
    results.push({
      name: "start pose continuity",
      ok: nearlyEqualVec(p.segments[1].start, a.end) && nearlyEqual(p.segments[1].start.theta, a.end.theta),
    });
  } catch (e: any) {
    results.push({
      name: "start pose continuity",
      ok: false,
      details: String(e),
    });
  }

  return results;
}
