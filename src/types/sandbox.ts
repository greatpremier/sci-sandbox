export type Discipline = "physics" | "chemistry" | "biology" | "sensors";
export type WorkspaceMode = "builder" | "lab";

export type ApparatusKind =
  // Physics
  | "rigid_block"
  | "sphere_projectile"
  | "inclined_ramp"
  | "pendulum_assembly"
  | "spring_oscillator"
  | "laser_emitter"
  | "optical_prism"
  | "convex_lens"
  | "dc_battery"
  | "resistor_load"
  | "circuit_switch"
  | "magnetic_coil"
  // Chemistry
  | "reaction_beaker"
  | "bunsen_burner"
  | "gas_chamber"
  | "reagent_dispenser"
  // Biology
  | "petri_ecosystem"
  | "enzyme_reactor"
  | "aquatic_plant"
  | "dna_splicer"
  // Sensors & Telemetry
  | "multimeter_probe"
  | "ph_thermometer_probe"
  | "motion_photogate"
  | "telemetry_oscilloscope";

export type SignalType =
  | "thermal"
  | "electrical"
  | "optical"
  | "chemical"
  | "mechanical"
  | "genetic"
  | "data";

export interface PortDef {
  id: string;
  label: string;
  direction: "in" | "out";
  signalType: SignalType;
  offsetX: number; // normalized -0.5..0.5 relative to node width
  offsetY: number; // normalized -0.5..0.5 relative to node height
}

export interface OverlayFlags {
  velocityVectors: boolean;
  forceVectors: boolean;
  magneticFields: boolean;
  thermalHeatmap: boolean;
  phIndicators: boolean;
  opticalRays: boolean;
  molecularZoom: boolean;
}

export interface EnvironmentConfig {
  gravity: number; // m/s^2 (default 9.81)
  ambientTempC: number; // °C (default 22)
  atmosphericPressureAtm: number; // atm (default 1.0)
  airDensity: number; // kg/m^3 (default 1.225)
  mutationRate: number; // 0..0.25 (default 0.03)
  ambientPh: number; // 0..14 (default 7.0)
  gridSnap: boolean;
  gridSize: number; // px (default 20)
  showGrid: boolean;
  showRulers: boolean;
  overlays: OverlayFlags;
}

export type ReagentSpecies =
  | "H2O"
  | "HCl"
  | "NaOH"
  | "AgNO3"
  | "NaCl"
  | "CuSO4"
  | "CH3COOH"
  | "NaHCO3"
  | "H2O2";

export type IndicatorType = "universal" | "phenolphthalein" | "bromothymol" | "litmus";

export type SplicedGeneType =
  | "WildType"
  | "GFP_Fluorescence"
  | "HeatShock_HSP70"
  | "Rapid_Mitosis"
  | "Enzyme_HyperCatalyst";

export interface SandboxNodeParams {
  // Common / Physics rigid bodies
  massKg?: number;
  friction?: number;
  restitution?: number;
  initialVx?: number;
  initialVy?: number;
  chargeC?: number;
  isStatic?: boolean;
  color?: string;

  // Ramp / Optics
  angleDeg?: number;
  lengthPx?: number;
  wavelengthNm?: number;
  intensity?: number;
  refractiveIndex?: number;
  focalLengthPx?: number;

  // Pendulum / Spring
  rodLengthM?: number;
  springConstant?: number;
  damping?: number;
  initialAngleDeg?: number;

  // Circuits & Magnetism
  voltageV?: number;
  resistanceOhm?: number;
  emitsHeat?: boolean;
  switchClosed?: boolean;
  currentA?: number;
  coilTurns?: number;

  // Chemistry
  volumeMl?: number;
  initialTempC?: number;
  reagentA?: ReagentSpecies;
  reagentB?: ReagentSpecies;
  molarityA?: number;
  molarityB?: number;
  indicatorType?: IndicatorType;
  boilingPointC?: number;
  flamePowerW?: number;
  burnerOn?: boolean;
  molesGas?: number;
  pistonMovable?: boolean;
  dispenseReagent?: ReagentSpecies;
  dripRateMlPerSec?: number;
  dispenserActive?: boolean;

  // Biology
  initialPrey?: number;
  initialPredators?: number;
  carryingCapacity?: number;
  preyGrowthRate?: number;
  predationRate?: number;
  nutrientLevel?: number;
  substrateConcMm?: number;
  enzymeConcUm?: number;
  optimalTempC?: number;
  optimalPh?: number;
  chlorophyllDensity?: number;
  ambientCO2Ppm?: number;
  dnaSequence?: string;
  splicedGene?: SplicedGeneType;
  allelePair?: string; // e.g. "Aa x Aa"

  // Sensors
  probeTargetMetric?: string;
  channelName?: string;
  sampleLabel?: string;
}

export interface ParticleState {
  x: number; // normalized 0..1 inside vessel
  y: number; // normalized 0..1 inside vessel
  vx: number;
  vy: number;
  kind: "liquid" | "gas" | "bubble" | "precipitate" | "ion_h" | "ion_oh";
  color: string;
}

export interface BioAgentState {
  x: number; // normalized 0..1 inside petri/ecosystem
  y: number; // normalized 0..1 inside petri/ecosystem
  vx: number;
  vy: number;
  species: "prey" | "predator";
  energy: number;
  traitSize: number; // heritable 0.5..2.0
  traitSpeed: number; // heritable 0.5..2.0
  glowing: boolean;
}

export interface OpticalRaySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  wavelengthNm: number;
  intensity: number;
}

export interface SandboxNodeState {
  // Physics runtime
  vx: number;
  vy: number;
  speed: number;
  ax: number;
  ay: number;
  forceMag: number;
  kineticEnergyJ: number;
  potentialEnergyJ: number;
  angularVelocity: number;
  pendulumAngleRad?: number;
  springExtensionPx?: number;

  // Electrical / Magnetic runtime
  voltageV: number;
  currentA: number;
  powerW: number;
  magneticFieldMt: number;
  circuitClosed: boolean;

  // Chemistry runtime
  tempC: number;
  ph: number;
  pressureAtm: number;
  liquidVolumeMl: number;
  gasMoles: number;
  precipitateMg: number;
  reactionProgress: number; // 0..1
  reactionRateMolPerS: number;
  boilingIntensity: number; // 0..1
  liquidColor: string;
  reactionEquation: string;
  particles: ParticleState[];

  // Biology runtime
  preyCount: number;
  predatorCount: number;
  generation: number;
  avgTraitSize: number;
  mutationDrift: number;
  enzymeVelocity: number;
  productConcMm: number;
  denaturedPercent: number;
  o2OutputRate: number;
  glucoseRate: number;
  photonFluxReceived: number;
  mrnaSequence: string;
  gcContentPct: number;
  agents: BioAgentState[];

  // Sensor / General readouts
  primaryValue: number;
  primaryUnit: string;
  secondaryValue: number;
  secondaryUnit: string;
  statusLabel: string;
  heatInputW: number;
  activeCouplings: string[];
}

export interface SandboxNode {
  id: string;
  kind: ApparatusKind;
  discipline: Discipline;
  label: string;
  x: number; // world coordinates (center)
  y: number;
  width: number;
  height: number;
  rotation: number; // radians
  lockedInLabMode: boolean;
  ports: PortDef[];
  params: SandboxNodeParams;
  state: SandboxNodeState;
}

export interface WireConnection {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
  signalType: SignalType;
}

export interface TelemetrySample {
  time: number;
  [channel: string]: number;
}

export interface HistogramBin {
  bucket: string;
  count: number;
  secondary?: number;
}

export interface CouplingEvent {
  sourceLabel: string;
  targetLabel: string;
  mechanism: string;
  magnitude: string;
}

export interface SimulationSnapshot {
  simTime: number;
  tickCount: number;
  nodes: SandboxNode[];
  opticalRays: OpticalRaySegment[];
  couplings: CouplingEvent[];
  telemetrySample: TelemetrySample;
  histogramBins: HistogramBin[];
  histogramTitle: string;
}

export interface SandboxSceneJSON {
  version: "1.0";
  name: string;
  description: string;
  discipline: Discipline | "cross";
  environment: EnvironmentConfig;
  nodes: SandboxNode[];
  wires: WireConnection[];
}

export interface CatalogItemDef {
  kind: ApparatusKind;
  discipline: Discipline;
  name: string;
  shortDesc: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultParams: SandboxNodeParams;
  ports: PortDef[];
  accentHex: string;
}

export interface LabPreset {
  id: string;
  name: string;
  discipline: Discipline | "cross";
  summary: string;
  scene: SandboxSceneJSON;
}
