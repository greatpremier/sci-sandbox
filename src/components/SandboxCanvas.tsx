import React, { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  Grid3x3,
  Hand,
  Maximize2,
  Microscope,
  MousePointer,
  Ruler,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { wavelengthToHex } from "../constants/catalog";
import { useLabTheme } from "../context/ThemeContext";
import {
  ApparatusKind,
  EnvironmentConfig,
  OpticalRaySegment,
  OverlayFlags,
  PortDef,
  SandboxNode,
  SignalType,
  SimulationSnapshot,
  WireConnection,
  WorkspaceMode,
} from "../types/sandbox";

interface SandboxCanvasProps {
  mode: WorkspaceMode;
  nodes: SandboxNode[];
  wires: WireConnection[];
  environment: EnvironmentConfig;
  selectedNodeId: string | null;
  snapshotRef: React.MutableRefObject<SimulationSnapshot | null>;
  onSelectNode: (nodeId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onDropCatalogItem: (kind: ApparatusKind, worldX: number, worldY: number) => void;
  onAddWire: (wire: Omit<WireConnection, "id">) => void;
  onDeleteWire: (wireId: string) => void;
  onToggleNodeQuickAction: (nodeId: string) => void;
  onUpdateEnvironment: (patch: Partial<EnvironmentConfig>) => void;
}

const SIGNAL_COLORS: Record<SignalType, string> = {
  electrical: "#fbbf24",
  thermal: "#f97316",
  optical: "#38bdf8",
  chemical: "#10b981",
  mechanical: "#60a5fa",
  genetic: "#ec4899",
  data: "#06b6d4",
};

function getPortWorldPos(node: SandboxNode, port: PortDef): { x: number; y: number } {
  const lx = port.offsetX * node.width;
  const ly = port.offsetY * node.height;
  const cos = Math.cos(node.rotation);
  const sin = Math.sin(node.rotation);
  return {
    x: node.x + lx * cos - ly * sin,
    y: node.y + lx * sin + ly * cos,
  };
}

export const SandboxCanvas: React.FC<SandboxCanvasProps> = ({
  mode,
  nodes,
  wires,
  environment,
  selectedNodeId,
  snapshotRef,
  onSelectNode,
  onMoveNode,
  onDropCatalogItem,
  onAddWire,
  onDeleteWire,
  onToggleNodeQuickAction,
  onUpdateEnvironment,
}) => {
  const { isLight } = useLabTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<"select" | "pan">("select");
  const [spaceDown, setSpaceDown] = useState(false);
  const [showOverlayMenu, setShowOverlayMenu] = useState(false);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewState, setViewState] = useState<{ panX: number; panY: number; zoom: number }>({
    panX: 40,
    panY: 30,
    zoom: 1,
  });

  const viewRef = useRef(viewState);
  viewRef.current = viewState;

  const propsRef = useRef({
    mode,
    nodes,
    wires,
    environment,
    selectedNodeId,
    isLight,
  });
  propsRef.current = { mode, nodes, wires, environment, selectedNodeId, isLight };

  // Interaction state refs for smooth pointer dragging without re-renders
  const dragRef = useRef<
    | { kind: "none" }
    | { kind: "pan"; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
    | { kind: "node"; nodeId: string; offsetX: number; offsetY: number; moved: boolean }
    | { kind: "wire"; fromNodeId: string; fromPort: PortDef; curWorldX: number; curWorldY: number }
  >({ kind: "none" });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { panX, panY, zoom } = viewRef.current;
    return {
      x: (sx - panX) / zoom,
      y: (sy - panY) / zoom,
    };
  };

  const snapCoord = (val: number) => {
    if (!environment.gridSnap) return val;
    const g = environment.gridSize || 20;
    return Math.round(val / g) * g;
  };

  const findPortAt = (wx: number, wy: number, list: SandboxNode[]): { node: SandboxNode; port: PortDef } | null => {
    const hitR = 11 / Math.max(0.5, viewRef.current.zoom);
    for (let i = list.length - 1; i >= 0; i--) {
      const node = list[i];
      for (const port of node.ports) {
        const pos = getPortWorldPos(node, port);
        if (Math.hypot(wx - pos.x, wy - pos.y) <= hitR) {
          return { node, port };
        }
      }
    }
    return null;
  };

  const findNodeAt = (wx: number, wy: number, list: SandboxNode[]): SandboxNode | null => {
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      const cos = Math.cos(-n.rotation);
      const sin = Math.sin(-n.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (Math.abs(lx) <= n.width / 2 + 6 && Math.abs(ly) <= n.height / 2 + 6) {
        return n;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const isMiddleOrRight = e.button === 1 || e.button === 2;
    if (tool === "pan" || spaceDown || isMiddleOrRight) {
      dragRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: viewRef.current.panX,
        origPanY: viewRef.current.panY,
      };
      return;
    }

    const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);
    const liveNodes = snapshotRef.current?.nodes ?? nodes;

    // 1. Check ports in Builder Mode
    if (mode === "builder") {
      const hitPort = findPortAt(wx, wy, liveNodes);
      if (hitPort && hitPort.port.direction === "out") {
        dragRef.current = {
          kind: "wire",
          fromNodeId: hitPort.node.id,
          fromPort: hitPort.port,
          curWorldX: wx,
          curWorldY: wy,
        };
        return;
      }
    }

    // 2. Check nodes
    const hitNode = findNodeAt(wx, wy, liveNodes);
    if (hitNode) {
      onSelectNode(hitNode.id);
      if (mode === "builder") {
        dragRef.current = {
          kind: "node",
          nodeId: hitNode.id,
          offsetX: wx - hitNode.x,
          offsetY: wy - hitNode.y,
          moved: false,
        };
      } else {
        // In Lab Mode, clicking toggleable apparatus (switch, burner, burette) toggles its state
        if (
          hitNode.kind === "circuit_switch" ||
          hitNode.kind === "bunsen_burner" ||
          hitNode.kind === "reagent_dispenser"
        ) {
          onToggleNodeQuickAction(hitNode.id);
        }
      }
      return;
    }

    // 3. Check wire click to delete in Builder Mode
    if (mode === "builder") {
      for (const w of wires) {
        const fromN = liveNodes.find((n) => n.id === w.fromNodeId);
        const toN = liveNodes.find((n) => n.id === w.toNodeId);
        const fromP = fromN?.ports.find((p) => p.id === w.fromPortId);
        const toP = toN?.ports.find((p) => p.id === w.toPortId);
        if (!fromN || !toN || !fromP || !toP) continue;
        const p1 = getPortWorldPos(fromN, fromP);
        const p2 = getPortWorldPos(toN, toP);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        if (Math.hypot(wx - midX, wy - midY) < 16) {
          onDeleteWire(w.id);
          return;
        }
      }
    }

    onSelectNode(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);
    setCursorWorld({ x: Math.round(wx), y: Math.round(wy) });

    const drag = dragRef.current;
    if (drag.kind === "pan") {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      setViewState((prev) => ({
        ...prev,
        panX: drag.origPanX + dx,
        panY: drag.origPanY + dy,
      }));
    } else if (drag.kind === "node") {
      drag.moved = true;
      const nx = snapCoord(wx - drag.offsetX);
      const ny = snapCoord(wy - drag.offsetY);
      onMoveNode(drag.nodeId, nx, ny);
    } else if (drag.kind === "wire") {
      drag.curWorldX = wx;
      drag.curWorldY = wy;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.kind === "wire") {
      const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);
      const liveNodes = snapshotRef.current?.nodes ?? nodes;
      const target = findPortAt(wx, wy, liveNodes);
      if (
        target &&
        target.node.id !== drag.fromNodeId &&
        target.port.direction === "in"
      ) {
        onAddWire({
          fromNodeId: drag.fromNodeId,
          fromPortId: drag.fromPort.id,
          toNodeId: target.node.id,
          toPortId: target.port.id,
          signalType: drag.fromPort.signalType,
        });
      }
    } else if (drag.kind === "node" && !drag.moved) {
      const liveNodes = snapshotRef.current?.nodes ?? nodes;
      const node = liveNodes.find((n) => n.id === drag.nodeId);
      if (
        node &&
        (node.kind === "circuit_switch" ||
          node.kind === "bunsen_burner" ||
          node.kind === "reagent_dispenser")
      ) {
        // Double-click or quick toggle handled via button/inspector; keep drag pure
      }
    }
    dragRef.current = { kind: "none" };
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setViewState((prev) => {
      const nextZoom = Math.max(0.35, Math.min(4.2, prev.zoom * factor));
      const wx = (sx - prev.panX) / prev.zoom;
      const wy = (sy - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: sx - wx * nextZoom,
        panY: sy - wy * nextZoom,
      };
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (mode !== "builder") return;
    const kind = e.dataTransfer.getData("application/omnilab-kind") as ApparatusKind;
    if (!kind) return;
    const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);
    onDropCatalogItem(kind, snapCoord(wx), snapCoord(wy));
  };

  // High-FPS Render Loop
  useEffect(() => {
    let rafId = 0;

    const renderFrame = (timeMs: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = window.devicePixelRatio || 1;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          const { panX, panY, zoom } = viewRef.current;
          const { nodes: propNodes, wires: propWires, environment: env, selectedNodeId: selId, isLight: light, mode: curMode } =
            propsRef.current;
          const liveSnap = snapshotRef.current;
          const activeNodes = liveSnap?.nodes ?? propNodes;
          const activeRays: OpticalRaySegment[] = liveSnap?.opticalRays ?? [];
          const showMicroDetail = zoom >= 2.1 || env.overlays.molecularZoom;

          // Background
          ctx.fillStyle = light ? "#f8fafc" : "#121212";
          ctx.fillRect(0, 0, w, h);

          ctx.save();
          ctx.translate(panX, panY);
          ctx.scale(zoom, zoom);

          // Grid
          if (env.showGrid) {
            drawGrid(ctx, w, h, panX, panY, zoom, env.gridSize || 20, light);
          }

          // Optical Rays
          if (env.overlays.opticalRays && activeRays.length > 0) {
            drawOpticalRays(ctx, activeRays);
          }

          // Wires
          drawWires(ctx, activeNodes, propWires, light, timeMs);

          // Pending Wire Drag
          if (dragRef.current.kind === "wire") {
            const fromN = activeNodes.find((n) => n.id === dragRef.current.fromNodeId);
            if (fromN) {
              const p1 = getPortWorldPos(fromN, dragRef.current.fromPort);
              ctx.save();
              ctx.strokeStyle = SIGNAL_COLORS[dragRef.current.fromPort.signalType];
              ctx.lineWidth = 2.5;
              ctx.setLineDash([6, 4]);
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(dragRef.current.curWorldX, dragRef.current.curWorldY);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Nodes
          for (const node of activeNodes) {
            drawApparatusNode(ctx, node, node.id === selId, env, light, timeMs, showMicroDetail, curMode);
          }

          ctx.restore();

          // Edge Rulers
          if (env.showRulers) {
            drawRulers(ctx, w, h, panX, panY, zoom, light);
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef]);

  const toggleOverlay = (key: keyof OverlayFlags) => {
    onUpdateEnvironment({
      overlays: {
        ...environment.overlays,
        [key]: !environment.overlays[key],
      },
    });
  };

  const toggleMicroScale = () => {
    const isMicro = viewState.zoom >= 2.1 || environment.overlays.molecularZoom;
    if (isMicro) {
      setViewState((prev) => ({ ...prev, zoom: 1.0 }));
      onUpdateEnvironment({ overlays: { ...environment.overlays, molecularZoom: false } });
    } else {
      setViewState((prev) => ({ ...prev, zoom: 2.3 }));
      onUpdateEnvironment({ overlays: { ...environment.overlays, molecularZoom: true } });
    }
  };

  const isMicroActive = viewState.zoom >= 2.1 || environment.overlays.molecularZoom;

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex-1 h-full overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className={`w-full h-full block ${
          tool === "pan" || spaceDown ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
        }`}
      />

      {/* Empty Canvas Prompt */}
      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="max-w-sm text-center px-6 py-5 rounded-lg border border-slate-200 dark:border-[#2a2a3b] bg-white/90 dark:bg-[#1a1a24]/90 backdrop-blur-sm">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Empty Scientific Sandbox
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Drag apparatus from the Left Inventory or load a preset from the top bar to start simulating Physics, Chemistry, and Biology.
            </p>
          </div>
        </div>
      )}

      {/* Top-Right Canvas HUD Toolbar */}
      <div className="absolute top-6 right-3 flex items-center gap-1.5 bg-white/95 dark:bg-[#1a1a24]/95 border border-slate-200 dark:border-[#2a2a3b] rounded-md px-2 py-1 shadow-sm">
        <button
          onClick={() => setTool("select")}
          title="Select & Drag Objects"
          className={`p-1.5 rounded text-xs transition-colors ${
            tool === "select"
              ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setTool("pan")}
          title="Pan Canvas (or hold Space)"
          className={`p-1.5 rounded text-xs transition-colors ${
            tool === "pan"
              ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Hand className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-slate-200 dark:bg-[#2a2a3b] mx-0.5" />

        <button
          onClick={() => onUpdateEnvironment({ gridSnap: !environment.gridSnap })}
          title="Toggle Grid Snap"
          className={`p-1.5 rounded text-xs transition-colors ${
            environment.gridSnap
              ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <Grid3x3 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onUpdateEnvironment({ showRulers: !environment.showRulers })}
          title="Toggle Measurement Rulers"
          className={`p-1.5 rounded text-xs transition-colors ${
            environment.showRulers
              ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-slate-200 dark:bg-[#2a2a3b] mx-0.5" />

        <button
          onClick={toggleMicroScale}
          title="Toggle Multi-Scale Molecular / Cellular Zoom"
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
            isMicroActive
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252536]"
          }`}
        >
          <Microscope className="w-3.5 h-3.5" />
          <span>{isMicroActive ? "Micro View" : "Macro View"}</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setShowOverlayMenu((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252536]"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Overlays</span>
          </button>
          {showOverlayMenu && (
            <div className="absolute right-0 top-full mt-1.5 w-52 rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] shadow-lg p-2 z-30 space-y-1">
              {(
                [
                  ["velocityVectors", "Velocity Vectors"],
                  ["forceVectors", "Force Vectors"],
                  ["magneticFields", "Magnetic Field Loops"],
                  ["thermalHeatmap", "Thermal Heat Halo"],
                  ["phIndicators", "pH Indicator Labels"],
                  ["opticalRays", "Optical Laser Rays"],
                  ["molecularZoom", "Force Molecular/Cell View"],
                ] as [keyof OverlayFlags, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between px-2 py-1 rounded text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#252536] cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={environment.overlays[key]}
                    onChange={() => toggleOverlay(key)}
                    className="accent-cyan-500"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Zoom & Coordinate Readout */}
      <div className="absolute bottom-3 right-3 flex items-center gap-2 bg-white/95 dark:bg-[#1a1a24]/95 border border-slate-200 dark:border-[#2a2a3b] rounded-md px-2.5 py-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <Crosshair className="w-3 h-3" />
          {cursorWorld.x}, {cursorWorld.y}
        </span>
        <div className="h-3.5 w-px bg-slate-200 dark:bg-[#2a2a3b]" />
        <button
          onClick={() => setViewState((p) => ({ ...p, zoom: Math.max(0.35, p.zoom / 1.15) }))}
          className="hover:text-cyan-500"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="w-10 text-center">{Math.round(viewState.zoom * 100)}%</span>
        <button
          onClick={() => setViewState((p) => ({ ...p, zoom: Math.min(4.2, p.zoom * 1.15) }))}
          className="hover:text-cyan-500"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setViewState({ panX: 40, panY: 30, zoom: 1 })}
          className="hover:text-cyan-500"
          title="Reset Camera"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ======================== CANVAS DRAWING HELPERS ========================

function drawGrid(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  panX: number,
  panY: number,
  zoom: number,
  gridSize: number,
  isLight: boolean
) {
  const left = -panX / zoom;
  const top = -panY / zoom;
  const right = left + viewW / zoom;
  const bottom = top + viewH / zoom;

  const step = gridSize;
  const majorStep = step * 5;
  const startX = Math.floor(left / step) * step;
  const startY = Math.floor(top / step) * step;

  ctx.lineWidth = 1 / zoom;

  for (let x = startX; x < right; x += step) {
    const isMajor = Math.round(x) % majorStep === 0;
    ctx.strokeStyle = isLight
      ? isMajor
        ? "rgba(148, 163, 184, 0.28)"
        : "rgba(148, 163, 184, 0.12)"
      : isMajor
      ? "rgba(148, 163, 184, 0.14)"
      : "rgba(148, 163, 184, 0.05)";
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }

  for (let y = startY; y < bottom; y += step) {
    const isMajor = Math.round(y) % majorStep === 0;
    ctx.strokeStyle = isLight
      ? isMajor
        ? "rgba(148, 163, 184, 0.28)"
        : "rgba(148, 163, 184, 0.12)"
      : isMajor
      ? "rgba(148, 163, 184, 0.14)"
      : "rgba(148, 163, 184, 0.05)";
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
}

function drawRulers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  panX: number,
  panY: number,
  zoom: number,
  isLight: boolean
) {
  const rulerSize = 18;
  ctx.fillStyle = isLight ? "rgba(241, 245, 249, 0.92)" : "rgba(26, 26, 36, 0.92)";
  ctx.fillRect(0, 0, w, rulerSize);
  ctx.fillRect(0, 0, rulerSize, h);

  ctx.strokeStyle = isLight ? "#cbd5e1" : "#2a2a3b";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, rulerSize);
  ctx.lineTo(w, rulerSize);
  ctx.moveTo(rulerSize, 0);
  ctx.lineTo(rulerSize, h);
  ctx.stroke();

  ctx.fillStyle = isLight ? "#64748b" : "#94a3b8";
  ctx.font = "9px 'JetBrains Mono', monospace";

  const worldStep = zoom < 0.7 ? 200 : 100;
  const startWx = Math.floor((-panX / zoom) / worldStep) * worldStep;
  const endWx = (-panX + w) / zoom;
  for (let wx = startWx; wx < endWx; wx += worldStep) {
    const sx = wx * zoom + panX;
    if (sx < rulerSize) continue;
    ctx.fillRect(sx, rulerSize - 5, 1, 5);
    ctx.fillText(`${wx}`, sx + 3, 11);
  }

  const startWy = Math.floor((-panY / zoom) / worldStep) * worldStep;
  const endWy = (-panY + h) / zoom;
  for (let wy = startWy; wy < endWy; wy += worldStep) {
    const sy = wy * zoom + panY;
    if (sy < rulerSize) continue;
    ctx.fillRect(rulerSize - 5, sy, 5, 1);
    ctx.save();
    ctx.translate(10, sy - 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${wy}`, 0, 0);
    ctx.restore();
  }
}

function drawOpticalRays(ctx: CanvasRenderingContext2D, rays: OpticalRaySegment[]) {
  for (const r of rays) {
    const color = wavelengthToHex(r.wavelengthNm);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.globalAlpha = Math.min(1, 0.35 + (r.intensity / 100) * 0.65);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWires(
  ctx: CanvasRenderingContext2D,
  nodes: SandboxNode[],
  wires: WireConnection[],
  isLight: boolean,
  timeMs: number
) {
  for (const w of wires) {
    const fromN = nodes.find((n) => n.id === w.fromNodeId);
    const toN = nodes.find((n) => n.id === w.toNodeId);
    if (!fromN || !toN) continue;
    const fromP = fromN.ports.find((p) => p.id === w.fromPortId);
    const toP = toN.ports.find((p) => p.id === w.toPortId);
    if (!fromP || !toP) continue;

    const p1 = getPortWorldPos(fromN, fromP);
    const p2 = getPortWorldPos(toN, toP);
    const dx = Math.abs(p2.x - p1.x) * 0.55;
    const color = SIGNAL_COLORS[w.signalType] || "#06b6d4";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.bezierCurveTo(p1.x + dx, p1.y, p2.x - dx, p2.y, p2.x, p2.y);
    ctx.stroke();

    // Animated signal pulse dot along cable
    const t = ((timeMs / 1400) % 1 + 1) % 1;
    const mt = 1 - t;
    const bx =
      mt ** 3 * p1.x +
      3 * mt ** 2 * t * (p1.x + dx) +
      3 * mt * t ** 2 * (p2.x - dx) +
      t ** 3 * p2.x;
    const by =
      mt ** 3 * p1.y +
      3 * mt ** 2 * t * p1.y +
      3 * mt * t ** 2 * p2.y +
      t ** 3 * p2.y;

    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.beginPath();
    ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawApparatusNode(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isSelected: boolean,
  env: EnvironmentConfig,
  isLight: boolean,
  timeMs: number,
  showMicro: boolean,
  mode: WorkspaceMode
) {
  ctx.save();
  ctx.translate(node.x, node.y);

  // Thermal heatmap glow behind heated vessels or active burners
  if (env.overlays.thermalHeatmap && (node.state.heatInputW > 20 || (node.kind === "bunsen_burner" && node.params.burnerOn) || node.state.tempC > 45)) {
    const intensity = Math.min(0.45, Math.max(0.12, (node.state.tempC - 20) / 140));
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, Math.max(node.width, node.height) * 0.9);
    grad.addColorStop(0, `rgba(249, 115, 22, ${intensity})`);
    grad.addColorStop(1, "rgba(249, 115, 22, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(node.width, node.height) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(node.rotation);

  const w = node.width;
  const h = node.height;
  const hw = w / 2;
  const hh = h / 2;

  switch (node.kind) {
    case "rigid_block": {
      ctx.fillStyle = node.params.color ?? "#38bdf8";
      ctx.globalAlpha = 0.22;
      ctx.fillRect(-hw, -hh, w, h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = node.params.color ?? "#38bdf8";
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, w, h);
      ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${(node.params.massKg ?? 2).toFixed(1)}kg`, 0, 3);
      break;
    }

    case "sphere_projectile": {
      const r = hw;
      ctx.fillStyle = node.params.color ?? "#06b6d4";
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = node.params.color ?? "#06b6d4";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
      ctx.font = "600 9px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${(node.params.massKg ?? 1).toFixed(1)}kg`, 0, 3);
      break;
    }

    case "inclined_ramp": {
      ctx.fillStyle = isLight ? "#cbd5e1" : "#2a2a3b";
      ctx.fillRect(-hw, -hh, w, h);
      ctx.strokeStyle = isLight ? "#64748b" : "#64748b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case "pendulum_assembly": {
      ctx.rotate(-node.rotation); // keep pendulum vertical frame
      const theta = node.state.pendulumAngleRad ?? 0.5;
      const rodPx = Math.min(130, Math.max(55, (node.params.rodLengthM ?? 1.5) * 62));
      const pivY = -hh + 14;
      const bx = Math.sin(theta) * rodPx;
      const by = pivY + Math.cos(theta) * rodPx;

      // Pivot bar
      ctx.fillStyle = "#64748b";
      ctx.fillRect(-26, pivY - 5, 52, 6);
      // Dashed arc
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, pivY, rodPx, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      ctx.setLineDash([]);
      // Rod
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, pivY);
      ctx.lineTo(bx, by);
      ctx.stroke();
      // Bob
      ctx.fillStyle = "#818cf8";
      ctx.beginPath();
      ctx.arc(bx, by, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e0e7ff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case "spring_oscillator": {
      const ext = node.state.springExtensionPx ?? 28;
      const topY = -hh + 10;
      const massY = topY + 65 + ext;
      ctx.fillStyle = "#64748b";
      ctx.fillRect(-24, topY - 4, 48, 5);
      // Coils
      ctx.strokeStyle = "#a78bfa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, topY);
      const coils = 8;
      for (let i = 1; i <= coils; i++) {
        const y = topY + ((massY - 16 - topY) * i) / coils;
        const x = i % 2 === 0 ? -12 : 12;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(0, massY - 16);
      ctx.stroke();
      // Mass
      ctx.fillStyle = "#a78bfa";
      ctx.fillRect(-18, massY - 16, 36, 32);
      break;
    }

    case "laser_emitter": {
      const nm = node.params.wavelengthNm ?? 532;
      const beamColor = wavelengthToHex(nm);
      ctx.fillStyle = isLight ? "#e2e8f0" : "#1e1e2e";
      ctx.strokeStyle = beamColor;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-hw, -hh, w, h);
      ctx.strokeRect(-hw, -hh, w, h);
      ctx.fillStyle = beamColor;
      ctx.fillRect(hw - 6, -5, 6, 10);
      ctx.fillStyle = isLight ? "#0f172a" : "#f1f5f9";
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${nm}nm`, -4, 4);
      break;
    }

    case "optical_prism": {
      ctx.fillStyle = "rgba(103, 232, 249, 0.16)";
      ctx.strokeStyle = "#67e8f9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "convex_lens": {
      ctx.fillStyle = "rgba(147, 197, 253, 0.22)";
      ctx.strokeStyle = "#93c5fd";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.quadraticCurveTo(hw * 1.4, 0, 0, hh);
      ctx.quadraticCurveTo(-hw * 1.4, 0, 0, -hh);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "dc_battery":
    case "resistor_load":
    case "circuit_switch":
    case "magnetic_coil": {
      drawElectricalComponent(ctx, node, env, isLight, timeMs);
      break;
    }

    case "reaction_beaker": {
      drawReactionBeaker(ctx, node, env, isLight, showMicro);
      break;
    }

    case "bunsen_burner": {
      drawBunsenBurner(ctx, node, isLight, timeMs);
      break;
    }

    case "gas_chamber": {
      drawGasChamber(ctx, node, isLight, showMicro);
      break;
    }

    case "reagent_dispenser": {
      drawDispenser(ctx, node, isLight, timeMs);
      break;
    }

    case "petri_ecosystem": {
      drawPetriEcosystem(ctx, node, isLight, showMicro);
      break;
    }

    case "enzyme_reactor": {
      drawEnzymeWell(ctx, node, isLight);
      break;
    }

    case "aquatic_plant": {
      drawAquaticPlant(ctx, node, isLight, timeMs);
      break;
    }

    case "dna_splicer": {
      drawDnaSplicer(ctx, node, isLight);
      break;
    }

    default: {
      // Sensors & Telemetry Nodes
      ctx.fillStyle = isLight ? "#ffffff" : "#1a1a24";
      ctx.strokeStyle = "#06b6d4";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 9px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(node.label.slice(0, 16), 0, -hh + 15);

      const valText =
        node.kind === "multimeter_probe"
          ? `${node.state.voltageV.toFixed(1)}V · ${node.state.currentA.toFixed(2)}A`
          : node.kind === "ph_thermometer_probe"
          ? `pH ${node.state.ph.toFixed(2)} · ${node.state.tempC.toFixed(1)}°C`
          : `${node.state.primaryValue.toFixed(2)} ${node.state.primaryUnit}`;

      ctx.fillStyle = isLight ? "#0f172a" : "#38bdf8";
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText(valText, 0, 8);

      ctx.fillStyle = node.state.statusLabel === "Active" ? "#10b981" : "#64748b";
      ctx.font = "500 9px 'JetBrains Mono', monospace";
      ctx.fillText(node.state.statusLabel.toUpperCase(), 0, hh - 9);
      break;
    }
  }

  // Selection frame
  if (isSelected) {
    ctx.strokeStyle = "#06b6d4";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-hw - 5, -hh - 5, w + 10, h + 10);
    ctx.setLineDash([]);
  }

  ctx.restore();

  // Unrotated Node Label + Velocity/Force Vectors + Ports
  ctx.save();
  ctx.translate(node.x, node.y);

  // Label below node
  ctx.fillStyle = isLight ? "#475569" : "#94a3b8";
  ctx.font = "500 10px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(node.label, 0, node.height / 2 + 16);

  // Velocity vector overlay
  if (env.overlays.velocityVectors && node.state.speed > 0.08 && (node.kind === "rigid_block" || node.kind === "sphere_projectile" || node.kind === "pendulum_assembly")) {
    const vx = node.state.vx * 11;
    const vy = node.state.vy * 11;
    drawArrow(ctx, 0, 0, vx, vy, "#06b6d4", `${node.state.speed.toFixed(1)}m/s`);
  }

  // Force vector overlay
  if (env.overlays.forceVectors && node.state.forceMag > 0.2 && (node.kind === "rigid_block" || node.kind === "sphere_projectile")) {
    drawArrow(ctx, 0, 0, node.state.ax * 3, node.state.ay * 3, "#f59e0b", `${node.state.forceMag.toFixed(1)}N`);
  }

  // Ports (always visible in Builder Mode, subtle in Lab Mode)
  if (mode === "builder" || isSelected) {
    for (const p of node.ports) {
      const pos = getPortWorldPos(node, p);
      const px = pos.x - node.x;
      const py = pos.y - node.y;
      ctx.fillStyle = SIGNAL_COLORS[p.signalType] || "#06b6d4";
      ctx.strokeStyle = isLight ? "#ffffff" : "#121212";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  dx: number,
  dy: number,
  color: string,
  label: string
) {
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const clamped = Math.min(len, 95);
  const ux = dx / len;
  const uy = dy / len;
  const x2 = x1 + ux * clamped;
  const y2 = y1 + uy * clamped;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const ang = Math.atan2(uy, ux);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 7 * Math.cos(ang - 0.45), y2 - 7 * Math.sin(ang - 0.45));
  ctx.lineTo(x2 - 7 * Math.cos(ang + 0.45), y2 - 7 * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();

  ctx.font = "600 9px 'JetBrains Mono', monospace";
  ctx.fillText(label, x2 + 6, y2 - 4);
  ctx.restore();
}

function drawElectricalComponent(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  env: EnvironmentConfig,
  isLight: boolean,
  timeMs: number
) {
  const w = node.width;
  const h = node.height;
  const hw = w / 2;
  const hh = h / 2;

  ctx.fillStyle = isLight ? "#ffffff" : "#1a1a24";
  ctx.strokeStyle = node.state.circuitClosed ? "#fbbf24" : "#475569";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, w, h, 5);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  if (node.kind === "dc_battery") {
    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 12px 'JetBrains Mono', monospace";
    ctx.fillText(`${(node.params.voltageV ?? 12).toFixed(1)}V`, 0, 2);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillText(`${node.state.currentA.toFixed(2)}A`, 0, hh - 7);
  } else if (node.kind === "resistor_load") {
    if (node.state.powerW > 1) {
      ctx.fillStyle = `rgba(251, 146, 60, ${Math.min(0.35, node.state.powerW / 120)})`;
      ctx.fillRect(-hw + 2, -hh + 2, w - 4, h - 4);
    }
    ctx.strokeStyle = node.state.powerW > 1 ? "#fb923c" : "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, 0);
    for (let i = 0; i < 6; i++) {
      ctx.lineTo(-hw + 16 + i * 11, i % 2 === 0 ? -9 : 9);
    }
    ctx.lineTo(hw - 8, 0);
    ctx.stroke();
    ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillText(`${(node.params.resistanceOhm ?? 12).toFixed(1)}Ω · ${node.state.powerW.toFixed(1)}W`, 0, hh - 5);
  } else if (node.kind === "circuit_switch") {
    const closed = node.params.switchClosed ?? true;
    ctx.strokeStyle = closed ? "#10b981" : "#f43f5e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.lineTo(18, closed ? 4 : -11);
    ctx.stroke();
    ctx.fillStyle = closed ? "#10b981" : "#f43f5e";
    ctx.font = "600 9px 'JetBrains Mono', monospace";
    ctx.fillText(closed ? "CLOSED" : "OPEN", 0, hh - 5);
  } else if (node.kind === "magnetic_coil") {
    if (env.overlays.magneticFields && node.state.magneticFieldMt > 0.1) {
      ctx.strokeStyle = `rgba(192, 132, 252, ${0.35 + 0.15 * Math.sin(timeMs / 250)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, hw + 22, hh + 18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 9, 0, 5, hh - 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = isLight ? "#0f172a" : "#e9d5ff";
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillText(`${node.state.magneticFieldMt.toFixed(1)} mT`, 0, hh - 3);
  }
}

function drawReactionBeaker(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  env: EnvironmentConfig,
  isLight: boolean,
  showMicro: boolean
) {
  const hw = node.width / 2;
  const hh = node.height / 2;
  const fillFrac = Math.min(0.84, Math.max(0.18, node.state.liquidVolumeMl / 360));
  const liqHeight = (node.height - 16) * fillFrac;
  const liqTop = hh - 6 - liqHeight;

  // Glass outline
  ctx.fillStyle = isLight ? "rgba(226, 232, 240, 0.25)" : "rgba(30, 30, 46, 0.55)";
  ctx.fillRect(-hw, -hh, node.width, node.height);

  // Liquid body
  ctx.fillStyle = node.state.liquidColor;
  ctx.fillRect(-hw + 3, liqTop, node.width - 6, liqHeight);

  // Precipitate layer
  if (node.state.precipitateMg > 5) {
    const pHeight = Math.min(18, node.state.precipitateMg / 90);
    ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
    ctx.fillRect(-hw + 4, hh - 6 - pHeight, node.width - 8, pHeight);
  }

  // Particles (Bubbles always visible, liquid molecules visible in Micro Zoom)
  for (const p of node.state.particles) {
    if (p.kind === "liquid" && !showMicro) continue;
    const px = -hw + p.x * node.width;
    const py = -hh + p.y * node.height;
    ctx.fillStyle = p.kind === "bubble" ? "rgba(255,255,255,0.85)" : p.kind === "precipitate" ? p.color : "#38bdf8";
    ctx.beginPath();
    ctx.arc(px, py, p.kind === "bubble" ? 2.5 : showMicro ? 3.2 : 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glass walls
  ctx.strokeStyle = isLight ? "#64748b" : "#94a3b8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hw - 4, -hh);
  ctx.lineTo(-hw, -hh + 6);
  ctx.lineTo(-hw, hh - 4);
  ctx.lineTo(hw, hh - 4);
  ctx.lineTo(hw, -hh + 6);
  ctx.lineTo(hw + 4, -hh);
  ctx.stroke();

  // Graduations
  ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const gy = hh - 10 - i * 22;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, gy);
    ctx.lineTo(-hw + 14, gy);
    ctx.stroke();
  }

  // Telemetry badge inside glass
  if (env.overlays.phIndicators) {
    ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`pH ${node.state.ph.toFixed(2)}`, 0, -hh + 16);
    ctx.fillText(`${node.state.tempC.toFixed(1)} °C`, 0, -hh + 30);
  }
}

function drawBunsenBurner(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isLight: boolean,
  timeMs: number
) {
  const hh = node.height / 2;
  // Base & Barrel
  ctx.fillStyle = isLight ? "#475569" : "#334155";
  ctx.fillRect(-26, hh - 12, 52, 10);
  ctx.fillRect(-7, -4, 14, hh - 6);

  if (node.params.burnerOn) {
    const flicker = Math.sin(timeMs / 55) * 3;
    const powerScale = Math.min(1.4, Math.max(0.6, (node.params.flamePowerW ?? 450) / 500));
    const fh = 32 * powerScale + flicker;
    // Outer orange/cyan flame
    ctx.fillStyle = "rgba(249, 115, 22, 0.85)";
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.quadraticCurveTo(0, -4 - fh * 1.2, 9, -4);
    ctx.fill();
    // Inner blue cone
    ctx.fillStyle = "rgba(56, 189, 248, 0.95)";
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.quadraticCurveTo(0, -4 - fh * 0.72, 5, -4);
    ctx.fill();
  }
}

function drawGasChamber(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isLight: boolean,
  showMicro: boolean
) {
  const hw = node.width / 2;
  const hh = node.height / 2;
  const volFrac = Math.min(0.95, Math.max(0.2, node.state.liquidVolumeMl / 3000));
  const pistonY = hh - 8 - (node.height - 24) * volFrac;

  ctx.fillStyle = isLight ? "rgba(226, 232, 240, 0.25)" : "rgba(30, 30, 46, 0.55)";
  ctx.fillRect(-hw, -hh, node.width, node.height);

  // Gas molecules
  for (const p of node.state.particles) {
    const px = -hw + p.x * node.width;
    const py = -hh + p.y * node.height;
    ctx.fillStyle = "#2dd4bf";
    ctx.beginPath();
    ctx.arc(px, py, showMicro ? 3.5 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Piston head & shaft
  ctx.fillStyle = "#64748b";
  ctx.fillRect(-hw + 3, pistonY - 6, node.width - 6, 10);
  ctx.fillRect(-4, -hh - 10, 8, pistonY + hh + 6);

  // Chamber frame
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.strokeRect(-hw, -hh, node.width, node.height);

  ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(`${node.state.pressureAtm.toFixed(2)} atm`, 0, hh - 22);
  ctx.fillText(`${node.state.tempC.toFixed(0)}°C · ${(node.state.liquidVolumeMl / 1000).toFixed(2)}L`, 0, hh - 9);
}

function drawDispenser(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isLight: boolean,
  timeMs: number
) {
  const hh = node.height / 2;
  ctx.fillStyle = isLight ? "#e2e8f0" : "#1e1e2e";
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 1.8;
  ctx.fillRect(-14, -hh, 28, node.height - 20);
  ctx.strokeRect(-14, -hh, 28, node.height - 20);

  // Tip
  ctx.beginPath();
  ctx.moveTo(-6, hh - 20);
  ctx.lineTo(0, hh - 4);
  ctx.lineTo(6, hh - 20);
  ctx.stroke();

  if (node.params.dispenserActive) {
    const dropY = hh + ((timeMs / 18) % 28);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(0, dropY, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
  ctx.font = "600 9px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(node.params.dispenseReagent ?? "NaOH", 0, -4);
}

function drawPetriEcosystem(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isLight: boolean,
  showMicro: boolean
) {
  const r = node.width / 2;
  ctx.fillStyle = isLight ? "rgba(226, 232, 240, 0.45)" : "rgba(20, 26, 32, 0.85)";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4ade80";
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const a of node.state.agents) {
    const ax = (a.x - 0.5) * node.width;
    const ay = (a.y - 0.5) * node.height;
    const rad = (a.species === "predator" ? 5.2 : 3.6) * a.traitSize;
    ctx.fillStyle =
      a.species === "predator"
        ? "#f43f5e"
        : a.glowing
        ? "#4ade80"
        : "#38bdf8";

    if (a.glowing) {
      ctx.shadowColor = "#4ade80";
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.arc(ax, ay, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Cellular nucleus visible in Micro Zoom
    if (showMicro) {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(ax, ay, rad * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = isLight ? "#0f172a" : "#e2e8f0";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(`Gen ${node.state.generation} · ${node.state.preyCount}/${node.state.predatorCount}`, 0, r - 12);
}

function drawEnzymeWell(ctx: CanvasRenderingContext2D, node: SandboxNode, isLight: boolean) {
  const hw = node.width / 2;
  const hh = node.height / 2;
  ctx.fillStyle = isLight ? "#ffffff" : "#1a1a24";
  ctx.strokeStyle = node.state.denaturedPercent > 35 ? "#f43f5e" : "#a3e635";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, node.width, node.height, 8);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#a3e635";
  ctx.font = "600 11px 'JetBrains Mono', monospace";
  ctx.fillText(`${node.state.enzymeVelocity.toFixed(1)} uM/s`, 0, -10);

  ctx.fillStyle = isLight ? "#475569" : "#cbd5e1";
  ctx.font = "10px 'JetBrains Mono', monospace";
  ctx.fillText(`${node.state.tempC.toFixed(1)}°C`, 0, 8);

  if (node.state.denaturedPercent > 5) {
    ctx.fillStyle = "#f43f5e";
    ctx.fillText(`Denat: ${node.state.denaturedPercent.toFixed(0)}%`, 0, 26);
  }
}

function drawAquaticPlant(
  ctx: CanvasRenderingContext2D,
  node: SandboxNode,
  isLight: boolean,
  timeMs: number
) {
  const hw = node.width / 2;
  const hh = node.height / 2;
  ctx.fillStyle = isLight ? "rgba(186, 230, 253, 0.25)" : "rgba(14, 116, 144, 0.16)";
  ctx.strokeStyle = "#22c55e";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, node.width, node.height, 6);
  ctx.fill();
  ctx.stroke();

  // Stem & leaves
  ctx.strokeStyle = "#22c55e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, hh - 10);
  ctx.lineTo(0, -14);
  ctx.stroke();

  ctx.fillStyle = "#16a34a";
  for (let i = 0; i < 4; i++) {
    const ly = hh - 26 - i * 16;
    ctx.beginPath();
    ctx.ellipse(-12, ly, 11, 4, -0.4, 0, Math.PI * 2);
    ctx.ellipse(12, ly, 11, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // O2 bubbles rising proportional to photosynthesis rate
  const bubbleCount = Math.min(8, Math.floor(node.state.o2OutputRate / 1.1) + 1);
  ctx.fillStyle = "rgba(224, 242, 254, 0.88)";
  for (let i = 0; i < bubbleCount; i++) {
    const phase = ((timeMs / 1200 + i * 0.21) % 1);
    const by = hh - 20 - phase * (node.height - 34);
    const bx = Math.sin(phase * 10 + i) * 10;
    ctx.beginPath();
    ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = isLight ? "#0f172a" : "#dcfce7";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(`O2: ${node.state.o2OutputRate.toFixed(1)} mL/h`, 0, -hh + 15);
}

function drawDnaSplicer(ctx: CanvasRenderingContext2D, node: SandboxNode, isLight: boolean) {
  const hw = node.width / 2;
  const hh = node.height / 2;
  ctx.fillStyle = isLight ? "#ffffff" : "#1a1a24";
  ctx.strokeStyle = "#ec4899";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, node.width, node.height, 6);
  ctx.fill();
  ctx.stroke();

  // Mini double helix graphic
  ctx.strokeStyle = "#ec4899";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = -hw + 14; x <= hw - 14; x += 4) {
    const y = -12 + Math.sin(x * 0.14) * 8;
    if (x === -hw + 14) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#38bdf8";
  ctx.beginPath();
  for (let x = -hw + 14; x <= hw - 14; x += 4) {
    const y = -12 - Math.sin(x * 0.14) * 8;
    if (x === -hw + 14) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText((node.params.splicedGene ?? "WildType").slice(0, 18), 0, 15);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "9px 'JetBrains Mono', monospace";
  ctx.fillText(`GC ${node.state.gcContentPct.toFixed(0)}% · ${node.params.allelePair ?? "Aa x Aa"}`, 0, 30);
}
