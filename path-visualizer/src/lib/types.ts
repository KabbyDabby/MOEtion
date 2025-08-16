export type Vec2 = { x: number; y: number };
export type Pose2 = Vec2 & { theta: number };
export type SegmentType = "move" | "turn";
export type Segment = {
  id: string;
  type: SegmentType;
  start: Pose2;
  end: Pose2;
  intermediates: Vec2[];
  turnFraction: number;
};
export type Path = { id: string; name: string; segments: Segment[] };
export type TestResult = { name: string; ok: boolean; details?: string };