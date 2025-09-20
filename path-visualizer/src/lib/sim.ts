import { type Path, type Vec2 } from "./types.ts";
import { dist, lerpAngle } from "./math.ts";
import { sampleQuinticPolyline } from "./splines.ts";

export type SegInfo = {
  startS: number;
  length: number;
  startTheta: number;
  endTheta: number;
  f: number;
  startTime: number;
  duration: number;
};
export type BuiltPath = {
  pts: Vec2[];
  cum: number[];
  segs: SegInfo[];
  total: number;
};

export function buildCompositePath(path: Path, smoothing: number, vmax: number, amax: number): BuiltPath {
  const pts: Vec2[] = [],
    cum: number[] = [],
    segs: SegInfo[] = [];
  let total = 0,
    totalTime = 0;
  
  for (const seg of path.segments) {
    if (seg.type !== "move") continue;
    const knots: Vec2[] = [seg.start, ...seg.intermediates, seg.end].map(
      (p) => ({ x: p.x, y: p.y }),
    );
    const samples = sampleQuinticPolyline(knots, 64, smoothing);
    if (
      pts.length &&
      samples.length &&
      dist(pts[pts.length - 1], samples[0]) < 1e-6
    )
      samples.shift();
    const startS = total;
    for (let i = 0; i < samples.length; i++) {
      pts.push(samples[i]);
      if (pts.length === 1) cum.push(0);
      else {
        total += dist(pts[pts.length - 1], pts[pts.length - 2]);
        cum.push(total);
      }
    }
    const length = Math.max(0, total - startS);
    
    // Calculate motion profile for this segment (starts and ends at zero velocity)
    const prof = makeProfile(length, vmax, amax, amax);
    
    segs.push({
      startS,
      length,
      startTheta: seg.start.theta,
      endTheta: seg.end.theta,
      f: seg.turnFraction,
      startTime: totalTime,
      duration: prof.T,
    });
    
    totalTime += prof.T;
  }
  return { pts, cum, segs, total };
}

export function sampleAtTime(built: BuiltPath, t: number, vmax: number, amax: number): { pos: Vec2; heading: number } {
  const { segs } = built;
  
  // Find which segment we're in based on time
  for (const seg of segs) {
    if (t >= seg.startTime && t <= seg.startTime + seg.duration) {
      const segTime = t - seg.startTime;
      
      // Create motion profile for this segment
      const prof = makeProfile(seg.length, vmax, amax, amax);
      const s = prof.sOfT(segTime);
      
      // Convert segment-local distance to global distance
      const globalS = seg.startS + s;
      
      const pos = sampleAtS(built, globalS);
      const heading = headingAtTime(built, t);
      
      return { pos, heading };
    }
  }
  
  // If we're past all segments, return the final position
  if (segs.length > 0) {
    const lastSeg = segs[segs.length - 1];
    const finalS = lastSeg.startS + lastSeg.length;
    const finalTime = lastSeg.startTime + lastSeg.duration;
    return {
      pos: sampleAtS(built, finalS),
      heading: headingAtTime(built, finalTime)
    };
  }
  
  return { pos: { x: 0, y: 0 }, heading: 0 };
}

export function getTotalTime(built: BuiltPath): number {
  if (built.segs.length === 0) return 0;
  const lastSeg = built.segs[built.segs.length - 1];
  return lastSeg.startTime + lastSeg.duration;
}

export function sampleAtS(built: BuiltPath, s: number): Vec2 {
  const { pts, cum } = built;
  if (pts.length <= 1) return pts[0] || { x: 0, y: 0 };
  if (s <= 0) return pts[0];
  if (s >= built.total) return pts[pts.length - 1];
  
  let i = 0;
  while (i < cum.length - 1 && cum[i + 1] < s) i++;
  
  if (i >= pts.length - 1) return pts[pts.length - 1];
  
  const t = (s - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]);
  return {
    x: pts[i].x + t * (pts[i + 1].x - pts[i].x),
    y: pts[i].y + t * (pts[i + 1].y - pts[i].y),
  };
}

export function headingAtS(built: BuiltPath, s: number): number {
  const { segs } = built;
  for (const seg of segs) {
    if (s >= seg.startS && s <= seg.startS + seg.length) {
      const t = seg.length > 0 ? (s - seg.startS) / seg.length : 0;
      return lerpAngle(seg.startTheta, seg.endTheta, t * seg.f);
    }
  }
  return segs.length > 0 ? segs[segs.length - 1].endTheta : 0;
}

export function headingAtTime(built: BuiltPath, time: number): number {
  const { segs } = built;
  for (const seg of segs) {
    if (time >= seg.startTime && time <= seg.startTime + seg.duration) {
      // Calculate time progress through this segment (0 to 1)
      const timeProgress = seg.duration > 0 ? (time - seg.startTime) / seg.duration : 0;
      
      // Turn fraction determines when the turn completes
      // f = 1.0 means turn completes at end of segment
      // f = 0.5 means turn completes halfway through segment
      const turnProgress = Math.min(timeProgress / seg.f, 1.0);
      
      return lerpAngle(seg.startTheta, seg.endTheta, turnProgress);
    }
  }
  return segs.length > 0 ? segs[segs.length - 1].endTheta : 0;
}

export function makeProfile(
  totalDist: number,
  vmax: number,
  amax: number,
  dmax: number,
) {
  if (totalDist <= 0) return { T: 0, sOfT: () => 0 };
  
  const t_accel = vmax / amax;
  const t_decel = vmax / dmax;
  const d_accel = 0.5 * amax * t_accel * t_accel;
  const d_decel = 0.5 * dmax * t_decel * t_decel;
  
  if (d_accel + d_decel >= totalDist) {
    const t_meet = Math.sqrt(totalDist / (0.5 * amax + 0.5 * dmax));
    const T = t_meet * (1 + amax / dmax);
    return {
      T,
      sOfT: (t: number) => {
        if (t <= 0) return 0;
        if (t >= T) return totalDist;
        if (t <= t_meet) return 0.5 * amax * t * t;
        const dt = t - t_meet;
        return d_accel + amax * t_meet * dt - 0.5 * dmax * dt * dt;
      },
    };
  }
  
  const d_cruise = totalDist - d_accel - d_decel;
  const t_cruise = d_cruise / vmax;
  const T = t_accel + t_cruise + t_decel;
  
  return {
    T,
    sOfT: (t: number) => {
      if (t <= 0) return 0;
      if (t >= T) return totalDist;
      if (t <= t_accel) return 0.5 * amax * t * t;
      if (t <= t_accel + t_cruise) {
        return d_accel + vmax * (t - t_accel);
      }
      const dt = t - t_accel - t_cruise;
      return d_accel + d_cruise + vmax * dt - 0.5 * dmax * dt * dt;
    },
  };
}