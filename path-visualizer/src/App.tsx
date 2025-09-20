import React, { useEffect, useMemo, useRef, useState } from "react";
import Num from "./components/Num.tsx";
import { type Path, type Segment, type TestResult, type Vec2 } from "./lib/types.ts";
import { headingDeg, normalizeAngle, add, sub, TAU } from "./lib/math.ts";
import {
  worldToCanvas,
  canvasToWorld,
  getCssViewport,
  makeViewport,
} from "./lib/viewport.ts";
import { sampleQuinticPolyline } from "./lib/splines.ts";
import {
  defaultPath,
  defaultSegment,
  enforceContinuity,
  newMoveSegmentFrom,
  newTurnSegmentFrom,
} from "./lib/model.ts";
import {
  buildCompositePath,
  sampleAtTime,
  getTotalTime,
} from "./lib/sim.ts";
import { runDevTests } from "./lib/tests.ts";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [path, setPath] = useState<Path>(defaultPath());
  const [activeSegmentId, setActiveSegmentId] = useState<string>("");
  const [dragState, setDragState] = useState<null | {
    segId: string;
    kind: "start" | "end" | { idx: number };
    offset: Vec2;
  }>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 720,
    h: 720,
  });
  const [smoothing, setSmoothing] = useState<number>(0.85);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [fieldImage, setFieldImage] = useState<HTMLImageElement | null>(null);

  const [params, setParams] = useState<{
    vmax: number;
    amax: number;
    weight: number;
  }>({
    vmax: 60,
    amax: 120,
    weight: 25,
  });

  // Simulation state
  const [simTime, setSimTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [manualTime, setManualTime] = useState(0);
  const simFrame = useRef<number | null>(null);
  const simStart = useRef<number>(0);
  const simData = useRef<{
    built: ReturnType<typeof buildCompositePath>;
    totalTime: number;
  } | null>(null);

  const setPathE = (mut: (old: Path) => Path) =>
    setPath((old) => enforceContinuity(mut(old)));

  // Generate colors for segment markers
  const getSegmentColor = (index: number) => {
    const colors = [
      "#ef4444", // red
      "#f97316", // orange  
      "#eab308", // yellow
      "#22c55e", // green
      "#06b6d4", // cyan
      "#3b82f6", // blue
      "#8b5cf6", // violet
      "#ec4899", // pink
    ];
    return colors[index % colors.length];
  };

  useEffect(() => {
    const onResize = () => {
      const windowWidth = window.innerWidth;
      const windowHeight = window.innerHeight;
      
      // Responsive sidebar width based on screen size
      let sidebarWidth;
      if (windowWidth <= 1200) {
        // Mobile/tablet: vertical layout, no sidebar width to account for
        sidebarWidth = 0;
      } else if (windowWidth <= 1400) {
        sidebarWidth = 500;
      } else {
        sidebarWidth = 600;
      }
      
      const gaps = 32; // padding and gaps
      const availableWidth = windowWidth - sidebarWidth - gaps;
      const availableHeight = windowHeight - 100; // account for top/bottom padding
      
      // Use more of the available space, maintaining square aspect ratio for field
      const size = Math.min(availableWidth * 0.95, availableHeight * 0.85);
      const minSize = windowWidth <= 1200 ? 400 : 600; // smaller minimum for mobile
      setCanvasSize({ w: Math.max(minSize, size), h: Math.max(minSize, size) });
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    setTestResults(runDevTests());
  }, []);

  // Load field image
  useEffect(() => {
    const img = new Image();
    img.onload = () => setFieldImage(img);
    img.src = "/field.png";
  }, []);

  // Build simulation data when path or parameters change
  useEffect(() => {
    const vmax = Math.max(1e-3, params.vmax);
    const amax = Math.max(1e-6, params.amax);
    const built = buildCompositePath(path, smoothing, vmax, amax);
    if (built.total > 0) {
      const totalTime = getTotalTime(built);
      const wasPlaying = playing;
      const currentTime = wasPlaying ? simTime : manualTime;
      
      // Stop playback while rebuilding
      if (playing) {
        setPlaying(false);
        if (simFrame.current) cancelAnimationFrame(simFrame.current);
        simFrame.current = null;
      }
      
      simData.current = { built, totalTime };
      
      // Clamp current time to new total time
      const clampedTime = Math.min(currentTime, totalTime);
      setSimTime(clampedTime);
      setManualTime(clampedTime);
      
      // Resume playback if it was playing
      if (wasPlaying && clampedTime < totalTime) {
        setPlaying(true);
        simStart.current = performance.now() / 1000 - clampedTime;
        const step = () => {
          if (!simData.current) return;
          const now = performance.now() / 1000;
          const t = now - simStart.current;
          setSimTime(t);
          if (t >= simData.current.totalTime) {
            // Auto-restart: reset to beginning and continue playing
            setSimTime(0);
            setManualTime(0);
            simStart.current = performance.now() / 1000;
          }
          simFrame.current = requestAnimationFrame(step);
        };
        simFrame.current = requestAnimationFrame(step);
      }
    } else {
      simData.current = null;
    }
  }, [path, smoothing, params.vmax, params.amax]);

  // Play/Stop
  function onPlay() {
    if (!simData.current) return;
    
    const currentTime = manualTime;
    if (currentTime >= simData.current.totalTime) {
      // If at end, restart from beginning
      setSimTime(0);
      setManualTime(0);
      simStart.current = performance.now() / 1000;
    } else {
      // Continue from current position
      setSimTime(currentTime);
      simStart.current = performance.now() / 1000 - currentTime;
    }
    
    setPlaying(true);
    const step = () => {
      if (!simData.current) return;
      const now = performance.now() / 1000;
      const t = now - simStart.current;
      setSimTime(t);
      if (t >= simData.current.totalTime) {
        // Auto-restart: reset to beginning and continue playing
        setSimTime(0);
        setManualTime(0);
        simStart.current = performance.now() / 1000;
      }
      simFrame.current = requestAnimationFrame(step);
    };
    simFrame.current = requestAnimationFrame(step);
  }
  function onStop() {
    setPlaying(false);
    if (simFrame.current) cancelAnimationFrame(simFrame.current);
    simFrame.current = null;
    // Keep current time for manual scrubbing
    setManualTime(simTime);
  }
  
  function onReset() {
    setPlaying(false);
    if (simFrame.current) cancelAnimationFrame(simFrame.current);
    simFrame.current = null;
    setSimTime(0);
    setManualTime(0);
    simData.current = null;
  }

  // Drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cssW = canvas.clientWidth,
      cssH = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (
      canvas.width !== Math.floor(cssW * dpr) ||
      canvas.height !== Math.floor(cssH * dpr)
    ) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const vp = makeViewport(cssW, cssH);

    // bg & field
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const tl = worldToCanvas(vp, { x: -72, y: 72 });
    const br = worldToCanvas(vp, { x: 72, y: -72 });
    
    // Draw field image if loaded
    if (fieldImage) {
      ctx.drawImage(fieldImage, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    }
    
    // Field border
    ctx.strokeStyle = "#1e3a8a";
    ctx.lineWidth = 2;
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

    // grid
    ctx.save();
    ctx.strokeStyle = "rgba(59,130,246,0.5)";
    ctx.lineWidth = 1;
    for (let g = -48; g <= 48; g += 24) {
      const a = worldToCanvas(vp, { x: g, y: -72 });
      const b = worldToCanvas(vp, { x: g, y: 72 });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      const c = worldToCanvas(vp, { x: -72, y: g });
      const d = worldToCanvas(vp, { x: 72, y: g });
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    ctx.restore();

    // axes
    ctx.save();
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 1.5;
    const axH = worldToCanvas(vp, { x: -72, y: 0 });
    const bxH = worldToCanvas(vp, { x: 72, y: 0 });
    ctx.beginPath();
    ctx.moveTo(axH.x, axH.y);
    ctx.lineTo(bxH.x, bxH.y);
    ctx.stroke();
    const axV = worldToCanvas(vp, { x: 0, y: -72 });
    const bxV = worldToCanvas(vp, { x: 0, y: 72 });
    ctx.beginPath();
    ctx.moveTo(axV.x, axV.y);
    ctx.lineTo(bxV.x, bxV.y);
    ctx.stroke();
    ctx.restore();

    // path & handles
    for (let segIndex = 0; segIndex < path.segments.length; segIndex++) {
      const seg = path.segments[segIndex];
      if (seg.type !== "move") continue;
      const knots: Vec2[] = [seg.start, ...seg.intermediates, seg.end].map(
        (p) => ({ x: p.x, y: p.y }),
      );
      const samples = sampleQuinticPolyline(knots, 64, smoothing);
      ctx.save();
      
      // Use segment color if it's the active segment, otherwise use default colors
      if (seg.id === activeSegmentId) {
        ctx.strokeStyle = "#22d3ee";
        ctx.lineWidth = 3;
      } else {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
      }
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const s = worldToCanvas(vp, samples[i]);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.stroke();
      ctx.restore();

      const drawHandle = (pt: Vec2, color: string) => {
        const c = worldToCanvas(vp, pt);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 6, 0, TAU);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "#0ea5e9";
        ctx.lineWidth = 1;
        ctx.stroke();
      };
      // Color start point: first segment uses blue, others use unique colors
      const startColor = segIndex === 0 ? "#0ea5e9" : getSegmentColor(segIndex - 1);
      drawHandle(seg.start, startColor);
      
      for (const p of seg.intermediates) drawHandle(p, "#2563eb");
      
      // Color end point with unique color for this segment
      drawHandle(seg.end, getSegmentColor(segIndex));

      // heading arrows
      const drawArrow = (base: Vec2, theta: number) => {
        const len = 18;
        const wpt = worldToCanvas(vp, base);
        const tip = {
          x: wpt.x + len * Math.cos(theta),
          y: wpt.y - len * Math.sin(theta),
        };
        ctx.beginPath();
        ctx.moveTo(wpt.x, wpt.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.strokeStyle = "#93c5fd";
        ctx.lineWidth = 2;
        ctx.stroke();
        const left = theta + 2.6,
          right = theta - 2.6;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tip.x + 6 * Math.cos(left), tip.y - 6 * Math.sin(left));
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tip.x + 6 * Math.cos(right), tip.y - 6 * Math.sin(right));
        ctx.stroke();
      };
      drawArrow(seg.start, seg.start.theta);
      drawArrow(seg.end, seg.end.theta);
    }

    // robot visualization
    const drawRobot = (pos: Vec2, heading: number) => {
      const size = 18;
      const half = size / 2;
      const c = worldToCanvas(vp, pos);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-heading); // canvas Y-down
      ctx.beginPath();
      ctx.rect(
        -half * vp.scale,
        -half * vp.scale,
        size * vp.scale,
        size * vp.scale,
      );
      ctx.strokeStyle = "#fcd34d";
      ctx.lineWidth = 2;
      ctx.stroke();
      // forward tick along +x (robot frame)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(half * vp.scale, 0);
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    };

    if (simData.current) {
      // Robot with trajectory data - show at current time position
      const { built, totalTime } = simData.current;
      const currentTime = playing ? Math.min(simTime, totalTime) : manualTime;
      const t = Math.min(Math.max(0, currentTime), totalTime);
      const vmax = Math.max(1e-3, params.vmax);
      const amax = Math.max(1e-6, params.amax);
      const { pos, heading } = sampleAtTime(built, t, vmax, amax);
      drawRobot(pos, heading);
    } else if (path.segments.length > 0) {
      // Robot before any trajectory run - show at starting position
      const startSeg = path.segments[0];
      if (startSeg.type === "move") {
        drawRobot(startSeg.start, startSeg.start.theta);
      }
    }
  }, [path, activeSegmentId, canvasSize, smoothing, playing, simTime, manualTime, params.vmax, params.amax, fieldImage]);

  // hit testing (non-first start, not draggable)
  function findHandleAt(
    posPx: Vec2,
  ): null | { segId: string; kind: "start" | "end" | { idx: number } } {
    const canvas = canvasRef.current!;
    const vp = getCssViewport(canvas);
    const HIT_R = 18;
    for (let si = 0; si < path.segments.length; si++) {
      const seg = path.segments[si];
      if (seg.type !== "move") continue;
      const pts: { pt: Vec2; kind: "start" | "end" | { idx: number } }[] = [];
      if (si === 0) pts.push({ pt: seg.start, kind: "start" });
      pts.push(
        ...seg.intermediates.map((p, i) => ({ pt: p, kind: { idx: i } })),
      );
      pts.push({ pt: seg.end, kind: "end" });
      for (const e of pts) {
        const c = worldToCanvas(vp, e.pt);
        const d = Math.hypot(c.x - posPx.x, c.y - posPx.y);
        if (d <= HIT_R) return { segId: seg.id, kind: e.kind };
      }
    }
    return null;
  }

  function onCanvasPointerDown(e: React.PointerEvent) {
    e.preventDefault();
    const canvas = canvasRef.current!;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const posPx = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const hit = findHandleAt(posPx);
    if (hit) {
      setActiveSegmentId(hit.segId);
      const vp = getCssViewport(canvas);
      const seg = path.segments.find((s) => s.id === hit.segId)!;
      const point =
        hit.kind === "start"
          ? seg.start
          : hit.kind === "end"
            ? seg.end
            : seg.intermediates[(hit.kind as { idx: number }).idx];
      const worldPos = canvasToWorld(vp, posPx);
      const offset = sub(point, worldPos);
      setDragState({ segId: hit.segId, kind: hit.kind, offset });
    } else if (e.ctrlKey) {
      const vp = getCssViewport(canvas);
      const w = canvasToWorld(vp, posPx);
      setPathE((old) => ({
        ...old,
        segments: old.segments.map((s) =>
          s.id !== activeSegmentId
            ? s
            : {
                ...s,
                intermediates: [...s.intermediates, { x: w.x, y: w.y }],
              },
        ),
      }));
    }
  }

  function onCanvasPointerMove(e: React.PointerEvent) {
    e.preventDefault();
    if (!dragState) return;
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const posPx = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const canvas = canvasRef.current!;
    const vp = getCssViewport(canvas);
    const w = canvasToWorld(vp, posPx);
    const newPos = add(w, dragState.offset);
    setPathE((old) => ({
      ...old,
      segments: old.segments.map((seg) => {
        if (seg.id !== dragState.segId) return seg;
        if (seg.type !== "move") return seg;
        if (dragState.kind === "start")
          return { ...seg, start: { ...seg.start, x: newPos.x, y: newPos.y } };
        if (dragState.kind === "end")
          return { ...seg, end: { ...seg.end, x: newPos.x, y: newPos.y } };
        const idx = (dragState.kind as { idx: number }).idx;
        const im = seg.intermediates.slice();
        im[idx] = { x: newPos.x, y: newPos.y };
        return { ...seg, intermediates: im };
      }),
    }));
  }

  function onCanvasPointerUp(e: React.PointerEvent) {
    e.preventDefault();
    try {
      (e.target as HTMLCanvasElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore capture release errors
    }
    setDragState(null);
  }

  // helpers
  function addMoveSegment() {
    setPath((old) => {
      let seg;
      if (old.segments.length === 0) {
        // First segment - use default segment
        seg = defaultSegment();
      } else {
        // Subsequent segments - continue from previous end
        const prevEnd = old.segments[old.segments.length - 1].end;
        seg = newMoveSegmentFrom(prevEnd);
      }
      const enforced = enforceContinuity({
        ...old,
        segments: [...old.segments, seg],
      });
      setActiveSegmentId(seg.id);
      return enforced;
    });
  }
  function addTurnSegment() {
    setPath((old) => {
      if (old.segments.length === 0) {
        // Can't add turn segment as first segment - add a move segment first
        const moveSeg = defaultSegment();
        const turnSeg = newTurnSegmentFrom(moveSeg.end);
        const enforced = enforceContinuity({
          ...old,
          segments: [moveSeg, turnSeg],
        });
        setActiveSegmentId(turnSeg.id);
        return enforced;
      } else {
        const prevEnd = old.segments[old.segments.length - 1].end;
        const seg = newTurnSegmentFrom(prevEnd);
        const enforced = enforceContinuity({
          ...old,
          segments: [...old.segments, seg],
        });
        setActiveSegmentId(seg.id);
        return enforced;
      }
    });
  }
  function removeSegmentAt(index: number) {
    setPath((old) => {
      const segs = old.segments.slice();
      segs.splice(index, 1);
      const enforced = enforceContinuity({
        ...old,
        segments: segs,
      });
      if (enforced.segments.length > 0) {
        const nextIdx = Math.min(index, enforced.segments.length - 1);
        setActiveSegmentId(enforced.segments[nextIdx].id);
      } else {
        setActiveSegmentId("");
      }
      return enforced;
    });
  }
  function updateSegmentAt(index: number, mut: (s: Segment) => Segment) {
    setPathE((old) => {
      const segs = old.segments.slice();
      segs[index] = mut(segs[index]);
      return { ...old, segments: segs };
    });
  }

  const headingWarning = useMemo(() => {
    const p = path;
    for (let i = 0; i < p.segments.length - 1; i++) {
      const a = p.segments[i],
        b = p.segments[i + 1];
      const d = Math.abs(
        headingDeg(normalizeAngle(a.end.theta - b.start.theta)),
      );
      if (d > 1e-2)
        return `Warning: segment ${i + 1} end heading (${headingDeg(a.end.theta).toFixed(1)}°) != segment ${i + 2} start heading (${headingDeg(b.start.theta).toFixed(1)}°). Consider adding a TURN segment.`;
    }
    return null;
  }, [path]);

  return (
    <div className="app">
      <div className="panel canvasPanel">
        <div className="hint">
          Field View (inches, range −72…72). Ctrl+Click to add an intermediate
          point to the active segment. Drag points to move.
        </div>
        <canvas
          ref={canvasRef}
          width={canvasSize.w}
          height={canvasSize.h}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerLeave={onCanvasPointerUp}
          style={{
            touchAction: "none",
            width: canvasSize.w,
            height: canvasSize.h,
            borderRadius: 16,
            border: "1px solid #1e293b",
          }}
        />
      </div>

      <div className="panel sidebar">
        <h1 style={{ color: "#7dd3fc", margin: 0 }}>MOEtion Pathing Visualizer</h1>

        <div className="buttons">
          <button className="button" onClick={addMoveSegment}>
            Add Segment
          </button>
          <button className="button button--secondary" onClick={addTurnSegment}>
            Add TURN
          </button>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            {playing ? (
              <button
                className="button button--stop"
                onClick={onStop}
              >
                Stop
              </button>
            ) : (
              <button
                className="button button--play"
                onClick={onPlay}
              >
                Play
              </button>
            )}
            {!playing && simData.current && (
              <button
                className="button button--secondary"
                onClick={onReset}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Timeline */}
        <div className="panel" style={{ background: "#0f172a" }}>
          <div className="sectionTitle">Timeline</div>
          <div style={{ position: "relative", marginTop: 8 }}>
            <input
              className="range"
              type="range"
              min={0}
              max={simData.current ? simData.current.totalTime : 1}
              step={0.01}
              value={playing ? simTime : manualTime}
              onChange={(e) => {
                if (!playing) {
                  setManualTime(parseFloat(e.target.value));
                }
              }}
              style={{ width: "100%" }}
            />
            
            {/* Segment markers */}
            {simData.current && (
              <div style={{ 
                position: "relative", 
                height: "8px", 
                marginTop: "4px", 
                marginBottom: "4px" 
              }}>
                {simData.current.built.segs.map((seg, i) => {
                  const endTime = seg.startTime + seg.duration;
                  const position = (endTime / simData.current!.totalTime) * 100;
                  return (
                    <div
                      key={i}
                      style={{
                        position: "absolute",
                        left: `${position}%`,
                        top: "0",
                        width: "6px",
                        height: "6px",
                        borderRadius: "50%",
                        backgroundColor: getSegmentColor(i),
                        transform: "translateX(-50%)",
                        border: "1px solid #1e293b",
                      }}
                      title={`Segment ${i + 1} end: ${endTime.toFixed(1)}s`}
                    />
                  );
                })}
              </div>
            )}
            
            {simData.current && (
              <div style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                marginTop: 4, 
                fontSize: "12px", 
                color: "#64748b" 
              }}>
                <span>0.0s</span>
                <span>{simData.current.totalTime.toFixed(1)}s</span>
              </div>
            )}
          </div>
        </div>

        <div className="panel" style={{ background: "#020617" }}>
          <div className="sectionTitle">Robot Parameters</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <Num
                label="Max Vel (in/s)"
                value={params.vmax}
                onChange={(v) => setParams((p) => ({ ...p, vmax: v }))}
              />
            </div>
            <div>
              <Num
                label="Max Accel (in/s²)"
                value={params.amax}
                onChange={(v) => setParams((p) => ({ ...p, amax: v }))}
              />
            </div>
            <div style={{ gridColumn: "1 / span 2" }}>
              <Num
                label="Weight (lb)"
                value={params.weight}
                onChange={(v) => setParams((p) => ({ ...p, weight: v }))}
              />
            </div>
          </div>
          <div className="small" style={{ marginTop: 4, fontSize: "11px", lineHeight: "1.3" }}>
            Robot stops at segment ends. Velocity/acceleration control motion profiles.
          </div>
        </div>

        <div>
          <div className="sectionTitle">Smoothing (tension)</div>
          <div className="row">
            <input
              className="range"
              type="range"
              min={0.5}
              max={1.1}
              step={0.05}
              value={smoothing}
              onChange={(e) => setSmoothing(parseFloat(e.target.value))}
            />
            <div style={{ width: 40, textAlign: "right", color: "#7dd3fc" }}>
              {smoothing.toFixed(2)}
            </div>
          </div>
          <div className="small">Lower = softer corners; higher = tighter.</div>
        </div>

        <div className="segmentList">
          {path.segments.length === 0 ? (
            <div style={{ 
              padding: "16px", 
              textAlign: "center", 
              color: "#64748b", 
              fontStyle: "italic" 
            }}>
              No segments yet. Click "Add Segment" to start creating your path.
            </div>
          ) : (
            path.segments.map((s, i) => (
            <div
              key={s.id}
              className={`segmentCard ${s.id === activeSegmentId ? "segmentCard--active" : ""}`}
              onClick={() => setActiveSegmentId(s.id)}
            >
              <div className="segmentHeader">
                <div>
                  Segment {i + 1} — {s.type === "turn" ? "TURN" : "MOVE"}
                </div>
                {s.id === activeSegmentId && (
                  <span className="segmentBadge">active</span>
                )}
              </div>

              {s.type === "move" ? (
                <div className="grid3">
                  {i === 0 ? (
                    <>
                      <div
                        className="small"
                        style={{ gridColumn: "1 / span 3" }}
                      >
                        Start Pose
                      </div>
                      <Num
                        label="x"
                        value={s.start.x}
                        onChange={(v) =>
                          updateSegmentAt(i, (seg) => ({
                            ...seg,
                            start: { ...seg.start, x: v },
                          }))
                        }
                      />
                      <Num
                        label="y"
                        value={s.start.y}
                        onChange={(v) =>
                          updateSegmentAt(i, (seg) => ({
                            ...seg,
                            start: { ...seg.start, y: v },
                          }))
                        }
                      />
                      <Num
                        label="θ (deg)"
                        value={headingDeg(s.start.theta)}
                        onChange={(deg) =>
                          updateSegmentAt(i, (seg) => ({
                            ...seg,
                            start: {
                              ...seg.start,
                              theta: normalizeAngle((deg * Math.PI) / 180),
                            },
                          }))
                        }
                      />
                    </>
                  ) : (
                    <div className="small" style={{ gridColumn: "1 / span 3" }}>
                      Start pose locked to end of Segment {i}.
                    </div>
                  )}

                  <div
                    className="small"
                    style={{ gridColumn: "1 / span 3", marginTop: 8 }}
                  >
                    End Pose
                  </div>
                  <Num
                    label="x"
                    value={s.end.x}
                    onChange={(v) =>
                      updateSegmentAt(i, (seg) => ({
                        ...seg,
                        end: { ...seg.end, x: v },
                      }))
                    }
                  />
                  <Num
                    label="y"
                    value={s.end.y}
                    onChange={(v) =>
                      updateSegmentAt(i, (seg) => ({
                        ...seg,
                        end: { ...seg.end, y: v },
                      }))
                    }
                  />
                  <Num
                    label="θ (deg)"
                    value={headingDeg(s.end.theta)}
                    onChange={(deg) =>
                      updateSegmentAt(i, (seg) => ({
                        ...seg,
                        end: {
                          ...seg.end,
                          theta: normalizeAngle((deg * Math.PI) / 180),
                        },
                      }))
                    }
                  />

                  <div
                    className="row"
                    style={{ gridColumn: "1 / span 3", marginTop: 8 }}
                  >
                    <span className="small">Turn Fraction</span>
                    <span style={{ color: "#7dd3fc" }}>
                      {s.turnFraction.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ gridColumn: "1 / span 3" }}>
                    <input
                      className="range"
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={s.turnFraction}
                      onChange={(e) =>
                        updateSegmentAt(i, (seg) => ({
                          ...seg,
                          turnFraction: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div style={{ gridColumn: "1 / span 3", marginTop: 8 }}>
                    <div className="row">
                      <div className="small">Intermediate Points</div>
                      <button
                        className="button button--secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSegmentAt(i, (seg) => ({
                            ...seg,
                            intermediates: [
                              ...seg.intermediates,
                              { x: 0, y: 0 },
                            ],
                          }));
                        }}
                      >
                        Add
                      </button>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      {s.intermediates.map((p, j) => (
                        <div 
                          key={j}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "auto 1fr 1fr auto",
                            gap: 8,
                            alignItems: "end"
                          }}
                        >
                          <div className="small">#{j + 1}</div>
                          <Num
                            label="x"
                            value={p.x}
                            onChange={(v) =>
                              updateSegmentAt(i, (seg) => {
                                const arr = seg.intermediates.slice();
                                arr[j] = { ...arr[j], x: v };
                                return { ...seg, intermediates: arr };
                              })
                            }
                          />
                          <Num
                            label="y"
                            value={p.y}
                            onChange={(v) =>
                              updateSegmentAt(i, (seg) => {
                                const arr = seg.intermediates.slice();
                                arr[j] = { ...arr[j], y: v };
                                return { ...seg, intermediates: arr };
                              })
                            }
                          />
                          <button
                            className="button button--danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateSegmentAt(i, (seg) => {
                                const arr = seg.intermediates.slice();
                                arr.splice(j, 1);
                                return { ...seg, intermediates: arr };
                              });
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid3">
                  <div className="small" style={{ gridColumn: "1 / span 3" }}>
                    Position locked at end of Segment {i} (x=
                    {s.start.x.toFixed(1)}, y={s.start.y.toFixed(1)}).
                  </div>
                  <div
                    className="small"
                    style={{ gridColumn: "1 / span 3", marginTop: 4 }}
                  >
                    Rotate To θ (deg)
                  </div>
                  <Num
                    label="θ (deg)"
                    value={headingDeg(s.end.theta)}
                    onChange={(deg) =>
                      updateSegmentAt(i, (seg) => ({
                        ...seg,
                        end: {
                          ...seg.end,
                          theta: normalizeAngle((deg * Math.PI) / 180),
                        },
                      }))
                    }
                  />
                </div>
              )}

              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  justifyContent: "end",
                }}
              >
                <button
                  className="button button--danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSegmentAt(i);
                  }}
                >
                  Delete this segment
                </button>
              </div>
            </div>
          )))}
        </div>

        {headingWarning && <div className="warn">{headingWarning}</div>}

        {testResults.length > 0 && (
          <div className="testBox">
            <div style={{ color: "#7dd3fc", marginBottom: 6 }}>Tests</div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {testResults.map((t, i) => (
                <li key={i} className={t.ok ? "testOk" : "testFail"}>
                  {t.ok ? "✔" : "✖"} {t.name}
                  {t.details ? (
                    <span style={{ color: "#94a3b8" }}> — {t.details}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="small">
          Tips:
          <ul style={{ marginTop: 6 }}>
            <li>
              Click a segment card to make it active; its handles highlight on
              the field.
            </li>
            <li>Drag points on the field to reshape the path.</li>
            <li>
              Ctrl+Click on the field to add an intermediate point to the active
              segment.
            </li>
            <li>
              Use TURN segments to fix heading continuity between MOVE segments.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}