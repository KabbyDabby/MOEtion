import { type Vec2 } from "./types.ts";

export type Viewport = {
  width: number;
  height: number;
  margin: number;
  scale: number;
  origin: { x: number; y: number };
};

export function makeViewport(width: number, height: number): Viewport {
  const margin = 24;
  const fieldExtent = 144;
  const scale = Math.min(
    (width - 2 * margin) / fieldExtent,
    (height - 2 * margin) / fieldExtent,
  );
  return {
    width,
    height,
    margin,
    scale,
    origin: { x: width / 2, y: height / 2 },
  };
}

export function getCssViewport(canvas: HTMLCanvasElement): Viewport {
  return makeViewport(canvas.clientWidth, canvas.clientHeight);
}

export function worldToCanvas(vp: Viewport, p: Vec2): Vec2 {
  return {
    x: vp.origin.x + p.x * vp.scale,
    y: vp.origin.y - p.y * vp.scale,
  };
}

export function canvasToWorld(vp: Viewport, p: Vec2): Vec2 {
  return {
    x: (p.x - vp.origin.x) / vp.scale,
    y: (vp.origin.y - p.y) / vp.scale,
  };
}