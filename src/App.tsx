import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InventoryDock } from "./components/InventoryDock";
import { PropertyInspector } from "./components/PropertyInspector";
import { ReportModal } from "./components/ReportModal";
import { SandboxCanvas } from "./components/SandboxCanvas";
import { SceneModal } from "./components/SceneModal";
import { TelemetryDrawer } from "./components/TelemetryDrawer";
import { TopToolbar } from "./components/TopToolbar";
import { createNodeFromCatalog, DEFAULT_ENVIRONMENT } from "./constants/catalog";
import { SANDBOX_PRESETS } from "./constants/presets";
import {
  ApparatusKind,
  CouplingEvent,
  EnvironmentConfig,
  HistogramBin,
  SandboxNode,
  SandboxSceneJSON,
  SimulationSnapshot,
  TelemetrySample,
  WireConnection,
  WorkspaceMode,
} from "./types/sandbox";
import { exportDataToCSV } from "./utils/exportUtils";

const STORAGE_TEMPLATES_KEY = "omnilab_sandbox_templates_v1";

function loadInitialSceneFromHash(): SandboxSceneJSON | null {
  try {
    const hash = window.location.hash;
    if (hash.startsWith("#scene=")) {
      const encoded = hash.slice("#scene=".length);
      const json = decodeURIComponent(escape(atob(encoded)));
      const parsed = JSON.parse(json) as SandboxSceneJSON;
      if (parsed && Array.isArray(parsed.nodes) && parsed.environment) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed hash
  }
  return null;
}

export function App() {
  const initialScene = useMemo(
    () => loadInitialSceneFromHash() ?? SANDBOX_PRESETS[0].scene,
    []
  );

  const [mode, setMode] = useState<WorkspaceMode>("builder");
  const [activePresetId, setActivePresetId] = useState<string>(SANDBOX_PRESETS[0].id);
  const [sceneName, setSceneName] = useState<string>(initialScene.name);
  const [sceneDesc, setSceneDesc] = useState<string>(initialScene.description);
  const [environment, setEnvironment] = useState<EnvironmentConfig>(initialScene.environment);
  const [nodes, setNodes] = useState<SandboxNode[]>(initialScene.nodes);
  const [wires, setWires] = useState<WireConnection[]>(initialScene.wires);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialScene.nodes[0]?.id ?? null
  );

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [simTime, setSimTime] = useState<number>(0);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>([]);
  const [histogramBins, setHistogramBins] = useState<HistogramBin[]>([]);
  const [histogramTitle, setHistogramTitle] = useState<string>("Telemetry Distribution");
  const [couplings, setCouplings] = useState<CouplingEvent[]>([]);

  const [showSceneModal, setShowSceneModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState<SandboxSceneJSON[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const workerRef = useRef<Worker | null>(null);
  const snapshotRef = useRef<SimulationSnapshot | null>(null);
  const lastUiSyncRef = useRef<number>(0);

  // Initialize Web Worker
  useEffect(() => {
    const worker = new Worker(new URL("./workers/simulationWorker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<{ type: string; snapshot: SimulationSnapshot }>) => {
      if (event.data.type !== "SNAPSHOT") return;
      const snap = event.data.snapshot;
      snapshotRef.current = snap;

      // Throttle React UI state updates to ~5 Hz while Canvas reads snapshotRef at 60 FPS
      const now = performance.now();
      if (now - lastUiSyncRef.current > 180) {
        lastUiSyncRef.current = now;
        setSimTime(snap.simTime);
        setNodes(snap.nodes);
        setHistogramBins(snap.histogramBins);
        setHistogramTitle(snap.histogramTitle);
        setCouplings(snap.couplings);

        if (Object.keys(snap.telemetrySample).length > 1) {
          setTelemetryHistory((prev) => {
            const last = prev[prev.length - 1];
            if (last && Math.abs(last.time - snap.telemetrySample.time) < 0.05) {
              return prev;
            }
            const next = [...prev, snap.telemetrySample];
            return next.length > 240 ? next.slice(next.length - 240) : next;
          });
        }
      }
    };

    worker.postMessage({ type: "INIT_SCENE", scene: initialScene });
    worker.postMessage({ type: "SET_PLAYBACK", playing: true, speed: 1 });

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [initialScene]);

  const loadFullScene = useCallback((scene: SandboxSceneJSON, presetId = "custom") => {
    setActivePresetId(presetId);
    setSceneName(scene.name);
    setSceneDesc(scene.description);
    setEnvironment(structuredClone(scene.environment));
    setNodes(structuredClone(scene.nodes));
    setWires(structuredClone(scene.wires));
    setSelectedNodeId(scene.nodes[0]?.id ?? null);
    setTelemetryHistory([]);
    setSimTime(0);
    snapshotRef.current = null;
    workerRef.current?.postMessage({ type: "INIT_SCENE", scene });
  }, []);

  const handleSelectPreset = (presetId: string) => {
    const preset = SANDBOX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    loadFullScene(preset.scene, preset.id);
  };

  const handleClearCanvas = () => {
    const blank: SandboxSceneJSON = {
      version: "1.0",
      name: "Custom Sandbox",
      description: "User-built multi-discipline simulation",
      discipline: "cross",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [],
      wires: [],
    };
    loadFullScene(blank, "preset_blank");
  };

  const handleResetScene = () => {
    const preset = SANDBOX_PRESETS.find((p) => p.id === activePresetId);
    if (preset) {
      loadFullScene(preset.scene, preset.id);
    } else {
      loadFullScene(
        {
          version: "1.0",
          name: sceneName,
          description: sceneDesc,
          discipline: "cross",
          environment,
          nodes,
          wires,
        },
        activePresetId
      );
    }
  };

  const handleTogglePlay = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    workerRef.current?.postMessage({ type: "SET_PLAYBACK", playing: next, speed });
  };

  const handleChangeSpeed = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    workerRef.current?.postMessage({ type: "SET_PLAYBACK", playing: isPlaying, speed: nextSpeed });
  };

  const handleStepForward = () => {
    workerRef.current?.postMessage({ type: "STEP_FORWARD" });
  };

  const handleFastForwardGen = () => {
    workerRef.current?.postMessage({ type: "FAST_FORWARD_GENERATIONS", steps: 400 });
  };

  const handleMoveNode = useCallback((nodeId: string, x: number, y: number) => {
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, x, y } : n)));
    workerRef.current?.postMessage({ type: "MOVE_NODE", nodeId, x, y });
  }, []);

  const handleDropCatalogItem = useCallback(
    (kind: ApparatusKind, wx: number, wy: number) => {
      const newNode = createNodeFromCatalog(kind, wx, wy);
      setNodes((prev) => {
        const next = [...prev, newNode];
        workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes: next, wires });
        return next;
      });
      setSelectedNodeId(newNode.id);
    },
    [wires]
  );

  const handleAddItemCenter = (kind: ApparatusKind) => {
    const offset = (nodes.length % 6) * 28;
    handleDropCatalogItem(kind, 420 + offset, 280 + offset);
  };

  const handleUpdateParams = (nodeId: string, patch: Partial<SandboxNode["params"]>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, params: { ...n.params, ...patch } } : n))
    );
    workerRef.current?.postMessage({ type: "UPDATE_NODE_PARAMS", nodeId, params: patch });
  };

  const handleUpdateNodeMeta = (
    nodeId: string,
    patch: Partial<Pick<SandboxNode, "label" | "lockedInLabMode">>
  ) => {
    setNodes((prev) => {
      const next = prev.map((n) => (n.id === nodeId ? { ...n, ...patch } : n));
      workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes: next, wires });
      return next;
    });
  };

  const handleDeleteNode = (nodeId: string) => {
    const nextNodes = nodes.filter((n) => n.id !== nodeId);
    const nextWires = wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId);
    setNodes(nextNodes);
    setWires(nextWires);
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes: nextNodes, wires: nextWires });
  };

  const handleDuplicateNode = (nodeId: string) => {
    const orig = nodes.find((n) => n.id === nodeId);
    if (!orig) return;
    const dup = createNodeFromCatalog(
      orig.kind,
      orig.x + 40,
      orig.y + 40,
      undefined,
      orig.params,
      `${orig.label} Copy`
    );
    const next = [...nodes, dup];
    setNodes(next);
    setSelectedNodeId(dup.id);
    workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes: next, wires });
  };

  const handleAddWire = (wire: Omit<WireConnection, "id">) => {
    const exists = wires.some(
      (w) =>
        w.fromNodeId === wire.fromNodeId &&
        w.fromPortId === wire.fromPortId &&
        w.toNodeId === wire.toNodeId &&
        w.toPortId === wire.toPortId
    );
    if (exists) return;
    const newWire: WireConnection = {
      ...wire,
      id: `wire_${Math.random().toString(36).slice(2, 8)}`,
    };
    const nextWires = [...wires, newWire];
    setWires(nextWires);
    workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes, wires: nextWires });
  };

  const handleDeleteWire = (wireId: string) => {
    const nextWires = wires.filter((w) => w.id !== wireId);
    setWires(nextWires);
    workerRef.current?.postMessage({ type: "SYNC_STRUCTURE", nodes, wires: nextWires });
  };

  const handleToggleNodeQuickAction = (nodeId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    if (target.kind === "circuit_switch") {
      handleUpdateParams(nodeId, { switchClosed: !target.params.switchClosed });
    } else if (target.kind === "bunsen_burner") {
      handleUpdateParams(nodeId, { burnerOn: !target.params.burnerOn });
    } else if (target.kind === "reagent_dispenser") {
      handleUpdateParams(nodeId, { dispenserActive: !target.params.dispenserActive });
    }
  };

  const handleUpdateEnvironment = (patch: Partial<EnvironmentConfig>) => {
    setEnvironment((prev) => {
      const next = { ...prev, ...patch };
      workerRef.current?.postMessage({ type: "UPDATE_ENV", environment: next });
      return next;
    });
  };

  const handleSaveTemplate = (name: string) => {
    const tpl: SandboxSceneJSON = {
      version: "1.0",
      name,
      description: sceneDesc,
      discipline: "cross",
      environment,
      nodes: nodes.map((n) => ({ ...n, state: { ...n.state, particles: [], agents: [] } })),
      wires,
    };
    const updated = [tpl, ...savedTemplates.filter((t) => t.name !== name)];
    setSavedTemplates(updated);
    localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
  };

  const handleDeleteTemplate = (name: string) => {
    const updated = savedTemplates.filter((t) => t.name !== name);
    setSavedTemplates(updated);
    localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const hasBiologyEco = useMemo(
    () => nodes.some((n) => n.kind === "petri_ecosystem"),
    [nodes]
  );

  const currentScene: SandboxSceneJSON = {
    version: "1.0",
    name: sceneName,
    description: sceneDesc,
    discipline: "cross",
    environment,
    nodes,
    wires,
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-[#121212] text-slate-900 dark:text-slate-100">
      {/* Zone 0: Top Studio Bar */}
      <TopToolbar
        mode={mode}
        onChangeMode={setMode}
        presets={SANDBOX_PRESETS}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onOpenSceneModal={() => setShowSceneModal(true)}
        onOpenReportModal={() => setShowReportModal(true)}
        onClearCanvas={handleClearCanvas}
        sceneName={sceneName}
      />

      {/* Main 3-Column Middle Workspace + Bottom Telemetry Drawer */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Zone 1: Left Inventory Dock */}
          <InventoryDock mode={mode} onAddItemCenter={handleAddItemCenter} />

          {/* Zone 2: Center Interactive Canvas */}
          <SandboxCanvas
            mode={mode}
            nodes={nodes}
            wires={wires}
            environment={environment}
            selectedNodeId={selectedNodeId}
            snapshotRef={snapshotRef}
            onSelectNode={setSelectedNodeId}
            onMoveNode={handleMoveNode}
            onDropCatalogItem={handleDropCatalogItem}
            onAddWire={handleAddWire}
            onDeleteWire={handleDeleteWire}
            onToggleNodeQuickAction={handleToggleNodeQuickAction}
            onUpdateEnvironment={handleUpdateEnvironment}
          />

          {/* Zone 3: Right Context-Aware Inspector */}
          <PropertyInspector
            mode={mode}
            selectedNode={selectedNode}
            allNodes={nodes}
            wires={wires}
            environment={environment}
            onUpdateParams={handleUpdateParams}
            onUpdateNodeMeta={handleUpdateNodeMeta}
            onDeleteNode={handleDeleteNode}
            onDuplicateNode={handleDuplicateNode}
            onDeleteWire={handleDeleteWire}
            onUpdateEnvironment={handleUpdateEnvironment}
          />
        </div>

        {/* Zone 4: Bottom Telemetry & Timeline Drawer */}
        <TelemetryDrawer
          isPlaying={isPlaying}
          speed={speed}
          simTime={simTime}
          hasBiologyEco={hasBiologyEco}
          telemetryHistory={telemetryHistory}
          histogramBins={histogramBins}
          histogramTitle={histogramTitle}
          couplings={couplings}
          onTogglePlay={handleTogglePlay}
          onStepForward={handleStepForward}
          onChangeSpeed={handleChangeSpeed}
          onFastForwardGen={handleFastForwardGen}
          onResetScene={handleResetScene}
          onExportCSV={() =>
            exportDataToCSV(telemetryHistory, `${sceneName.toLowerCase().replace(/\s+/g, "_")}.csv`)
          }
          onClearTelemetry={() => setTelemetryHistory([])}
        />
      </div>

      {/* Modals */}
      <SceneModal
        isOpen={showSceneModal}
        onClose={() => setShowSceneModal(false)}
        scene={currentScene}
        savedTemplates={savedTemplates}
        onLoadScene={(s) => loadFullScene(s, "custom")}
        onSaveTemplate={handleSaveTemplate}
        onDeleteTemplate={handleDeleteTemplate}
      />

      <ReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        sceneName={sceneName}
        simTime={simTime}
        nodes={nodes}
        telemetryHistory={telemetryHistory}
        couplings={couplings}
      />
    </div>
  );
}

export default App;
