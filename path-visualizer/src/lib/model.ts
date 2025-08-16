import { type Path, type Pose2, type Segment } from "./types.ts";
import { uuid } from "./math.ts";

export function defaultSegment(): Segment {
  return {
    id: uuid(),
    type: "move",
    start: { x: -48, y: -48, theta: 0 },
    end: { x: 48, y: 48, theta: Math.PI / 2 },
    intermediates: [{ x: -20, y: 40 }],
    turnFraction: 1.0,
  };
}

export function newMoveSegmentFrom(prevEnd: Pose2): Segment {
  return {
    id: uuid(),
    type: "move",
    start: { ...prevEnd },
    end: { x: prevEnd.x + 24, y: prevEnd.y, theta: prevEnd.theta },
    intermediates: [],
    turnFraction: 1.0,
  };
}

export function newTurnSegmentFrom(prevEnd: Pose2): Segment {
  return {
    id: uuid(),
    type: "turn",
    start: { ...prevEnd },
    end: { x: prevEnd.x, y: prevEnd.y, theta: prevEnd.theta },
    intermediates: [],
    turnFraction: 1.0,
  };
}

export function defaultPath(name = "Path"): Path {
  return { id: uuid(), name, segments: [defaultSegment()] };
}

export function enforceContinuity(path: Path): Path {
  const segs = path.segments.map((s) => ({
    ...s,
    start: { ...s.start },
    end: { ...s.end },
    intermediates: s.intermediates.map((p) => ({ ...p })),
  }));
  for (let i = 1; i < segs.length; i++) {
    const prevEnd = segs[i - 1].end;
    segs[i].start = { ...prevEnd };
  }
  return { ...path, segments: segs };
}