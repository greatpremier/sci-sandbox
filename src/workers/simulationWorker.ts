import { SandboxSimulationEngine } from "../engine/simulationEngine";
import { SANDBOX_PRESETS } from "../constants/presets";
import { EnvironmentConfig, SandboxNode, SandboxSceneJSON, WireConnection } from "../types/sandbox";

type WorkerCommand =
  | { type: "INIT_SCENE"; scene: SandboxSceneJSON }
  | { type: "SYNC_STRUCTURE"; nodes: SandboxNode[]; wires: WireConnection[] }
  | { type: "UPDATE_NODE_PARAMS"; nodeId: string; params: Partial<SandboxNode["params"]> }
  | { type: "MOVE_NODE"; nodeId: string; x: number; y: number; rotation?: number }
  | { type: "UPDATE_ENV"; environment: EnvironmentConfig }
  | { type: "SET_PLAYBACK"; playing: boolean; speed: number }
  | { type: "STEP_FORWARD" }
  | { type: "FAST_FORWARD_GENERATIONS"; steps: number };

const engine = new SandboxSimulationEngine(SANDBOX_PRESETS[0].scene);
let isPlaying = true;
let speedMultiplier = 1;
let tickCounter = 0;

function emitSnapshot(force = false) {
  // Emit telemetry at ~30fps when running to keep message passing crisp, or immediately when forced
  if (force || tickCounter % 2 === 0) {
    const snapshot = engine.buildSnapshot();
    self.postMessage({ type: "SNAPSHOT", snapshot });
  }
}

setInterval(() => {
  if (!isPlaying) return;
  const subSteps = speedMultiplier >= 1 ? Math.min(10, Math.round(speedMultiplier)) : 1;
  const dt = speedMultiplier < 1 ? (1 / 60) * speedMultiplier : 1 / 60;

  for (let i = 0; i < subSteps; i++) {
    engine.step(dt, false);
  }
  tickCounter++;
  emitSnapshot(false);
}, 16);

self.onmessage = (event: MessageEvent<WorkerCommand>) => {
  const msg = event.data;
  switch (msg.type) {
    case "INIT_SCENE":
      engine.loadScene(msg.scene);
      emitSnapshot(true);
      break;
    case "SYNC_STRUCTURE":
      engine.syncStructure(msg.nodes, msg.wires);
      emitSnapshot(true);
      break;
    case "UPDATE_NODE_PARAMS":
      engine.updateNodeParams(msg.nodeId, msg.params);
      emitSnapshot(true);
      break;
    case "MOVE_NODE":
      engine.moveNode(msg.nodeId, msg.x, msg.y, msg.rotation);
      emitSnapshot(true);
      break;
    case "UPDATE_ENV":
      engine.updateEnvironment(msg.environment);
      emitSnapshot(true);
      break;
    case "SET_PLAYBACK":
      isPlaying = msg.playing;
      speedMultiplier = msg.speed;
      break;
    case "STEP_FORWARD":
      engine.step(1 / 60, false);
      emitSnapshot(true);
      break;
    case "FAST_FORWARD_GENERATIONS": {
      const snap = engine.fastForwardGenerations(msg.steps);
      self.postMessage({ type: "SNAPSHOT", snapshot: snap });
      break;
    }
  }
};
