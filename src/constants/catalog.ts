import {
  ApparatusKind,
  CatalogItemDef,
  EnvironmentConfig,
  IndicatorType,
  ReagentSpecies,
  SandboxNode,
  SandboxNodeState,
} from "../types/sandbox";

export const DEFAULT_ENVIRONMENT: EnvironmentConfig = {
  gravity: 9.81,
  ambientTempC: 22.0,
  atmosphericPressureAtm: 1.0,
  airDensity: 1.225,
  mutationRate: 0.03,
  ambientPh: 7.0,
  gridSnap: true,
  gridSize: 20,
  showGrid: true,
  showRulers: true,
  overlays: {
    velocityVectors: true,
    forceVectors: false,
    magneticFields: true,
    thermalHeatmap: true,
    phIndicators: true,
    opticalRays: true,
    molecularZoom: false,
  },
};

export interface ReactionRule {
  id: string;
  reagentA: ReagentSpecies;
  reagentB: ReagentSpecies;
  equation: string;
  activationTempC: number;
  enthalpyDeltaKj: number; // negative = exothermic, positive = endothermic
  producesPrecipitate: boolean;
  precipitateColor: string;
  precipitateName: string;
  producesGas: boolean;
  gasName: string;
  productPhBias: number; // neutral ~7, acidic <7, basic >7
}

export const REACTION_MATRIX: ReactionRule[] = [
  {
    id: "acid_base_hcl_naoh",
    reagentA: "HCl",
    reagentB: "NaOH",
    equation: "HCl(aq) + NaOH(aq) -> NaCl(aq) + H2O(l)",
    activationTempC: 10,
    enthalpyDeltaKj: -57.3,
    producesPrecipitate: false,
    precipitateColor: "#ffffff",
    precipitateName: "",
    producesGas: false,
    gasName: "",
    productPhBias: 7.0,
  },
  {
    id: "precip_agno3_nacl",
    reagentA: "AgNO3",
    reagentB: "NaCl",
    equation: "AgNO3(aq) + NaCl(aq) -> AgCl(s)v + NaNO3(aq)",
    activationTempC: 15,
    enthalpyDeltaKj: -65.5,
    producesPrecipitate: true,
    precipitateColor: "#e2e8f0",
    precipitateName: "AgCl",
    producesGas: false,
    gasName: "",
    productPhBias: 6.8,
  },
  {
    id: "precip_cuso4_naoh",
    reagentA: "CuSO4",
    reagentB: "NaOH",
    equation: "CuSO4(aq) + 2NaOH(aq) -> Cu(OH)2(s)v + Na2SO4(aq)",
    activationTempC: 15,
    enthalpyDeltaKj: -42.0,
    producesPrecipitate: true,
    precipitateColor: "#0284c7",
    precipitateName: "Cu(OH)2",
    producesGas: false,
    gasName: "",
    productPhBias: 8.5,
  },
  {
    id: "gas_vinegar_bicarb",
    reagentA: "CH3COOH",
    reagentB: "NaHCO3",
    equation: "CH3COOH + NaHCO3 -> CH3COONa + H2O + CO2(g)^",
    activationTempC: 12,
    enthalpyDeltaKj: 18.2,
    producesPrecipitate: false,
    precipitateColor: "#ffffff",
    precipitateName: "",
    producesGas: true,
    gasName: "CO2",
    productPhBias: 6.4,
  },
  {
    id: "decomp_h2o2",
    reagentA: "H2O2",
    reagentB: "H2O",
    equation: "2H2O2(aq) -> 2H2O(l) + O2(g)^",
    activationTempC: 35,
    enthalpyDeltaKj: -98.0,
    producesPrecipitate: false,
    precipitateColor: "#ffffff",
    precipitateName: "",
    producesGas: true,
    gasName: "O2",
    productPhBias: 7.0,
  },
];

export const REAGENT_PH_MAP: Record<ReagentSpecies, number> = {
  H2O: 7.0,
  HCl: 1.1,
  NaOH: 13.0,
  AgNO3: 5.8,
  NaCl: 7.0,
  CuSO4: 4.4,
  CH3COOH: 2.9,
  NaHCO3: 8.4,
  H2O2: 6.2,
};

export function getIndicatorColor(ph: number, indicator: IndicatorType): string {
  if (indicator === "phenolphthalein") {
    if (ph < 8.2) return "rgba(203, 213, 225, 0.34)";
    if (ph < 9.5) return "rgba(244, 114, 182, 0.62)";
    return "rgba(219, 39, 119, 0.80)";
  }
  if (indicator === "bromothymol") {
    if (ph < 6.0) return "rgba(250, 204, 21, 0.72)";
    if (ph <= 7.6) return "rgba(16, 185, 129, 0.72)";
    return "rgba(37, 99, 235, 0.76)";
  }
  if (indicator === "litmus") {
    if (ph < 5.5) return "rgba(239, 68, 68, 0.72)";
    if (ph > 8.2) return "rgba(59, 130, 246, 0.74)";
    return "rgba(168, 85, 247, 0.65)";
  }
  // Universal indicator spectrum
  if (ph < 2.5) return "rgba(239, 68, 68, 0.76)";
  if (ph < 4.5) return "rgba(249, 115, 22, 0.74)";
  if (ph < 6.2) return "rgba(234, 179, 8, 0.72)";
  if (ph <= 7.6) return "rgba(16, 185, 129, 0.72)";
  if (ph < 9.5) return "rgba(6, 182, 212, 0.74)";
  if (ph < 11.5) return "rgba(59, 130, 246, 0.76)";
  return "rgba(139, 92, 246, 0.80)";
}

export function wavelengthToHex(nm: number): string {
  if (nm < 440) return "#a855f7";
  if (nm < 485) return "#3b82f6";
  if (nm < 515) return "#06b6d4";
  if (nm < 565) return "#22c55e";
  if (nm < 595) return "#eab308";
  if (nm < 625) return "#f97316";
  return "#ef4444";
}

export const APPARATUS_CATALOG: CatalogItemDef[] = [
  // PHYSICS
  {
    kind: "rigid_block",
    discipline: "physics",
    name: "Mass Block",
    shortDesc: "Rigid body with tunable mass, friction, and restitution",
    defaultWidth: 56,
    defaultHeight: 56,
    accentHex: "#38bdf8",
    defaultParams: {
      massKg: 2.0,
      friction: 0.25,
      restitution: 0.4,
      initialVx: 0,
      initialVy: 0,
      color: "#38bdf8",
    },
    ports: [
      { id: "mech_out", label: "Motion", direction: "out", signalType: "mechanical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "sphere_projectile",
    discipline: "physics",
    name: "Elastic Sphere",
    shortDesc: "Dynamic ball for collisions, momentum, and projectile arcs",
    defaultWidth: 44,
    defaultHeight: 44,
    accentHex: "#06b6d4",
    defaultParams: {
      massKg: 1.0,
      friction: 0.05,
      restitution: 0.88,
      initialVx: 4.5,
      initialVy: -2.0,
      color: "#06b6d4",
    },
    ports: [
      { id: "mech_out", label: "Motion", direction: "out", signalType: "mechanical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "inclined_ramp",
    discipline: "physics",
    name: "Inclined Plane",
    shortDesc: "Static tilted surface with adjustable angle and friction",
    defaultWidth: 260,
    defaultHeight: 20,
    accentHex: "#64748b",
    defaultParams: {
      angleDeg: 18,
      friction: 0.15,
      restitution: 0.3,
      lengthPx: 260,
      isStatic: true,
    },
    ports: [],
  },
  {
    kind: "pendulum_assembly",
    discipline: "physics",
    name: "Simple Pendulum",
    shortDesc: "Oscillating bob with rod length, mass, and damping",
    defaultWidth: 100,
    defaultHeight: 160,
    accentHex: "#818cf8",
    defaultParams: {
      rodLengthM: 1.5,
      massKg: 1.5,
      initialAngleDeg: 35,
      damping: 0.01,
    },
    ports: [
      { id: "mech_out", label: "Angle/Vel", direction: "out", signalType: "mechanical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "spring_oscillator",
    discipline: "physics",
    name: "Harmonic Spring",
    shortDesc: "Hooke's law spring-mass oscillator (F = -kx)",
    defaultWidth: 80,
    defaultHeight: 150,
    accentHex: "#a78bfa",
    defaultParams: {
      springConstant: 24,
      massKg: 1.2,
      damping: 0.02,
      initialVy: 0,
    },
    ports: [
      { id: "mech_out", label: "Oscillation", direction: "out", signalType: "mechanical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "laser_emitter",
    discipline: "physics",
    name: "Tunable Laser",
    shortDesc: "Monochromatic beam (380-750 nm) for optics & photosynthesis",
    defaultWidth: 86,
    defaultHeight: 34,
    accentHex: "#f43f5e",
    defaultParams: {
      wavelengthNm: 532,
      intensity: 85,
      angleDeg: 0,
    },
    ports: [
      { id: "opt_out", label: "Beam", direction: "out", signalType: "optical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "optical_prism",
    discipline: "physics",
    name: "Glass Prism",
    shortDesc: "Dispersive triangular prism obeying Snell's law",
    defaultWidth: 86,
    defaultHeight: 76,
    accentHex: "#67e8f9",
    defaultParams: {
      refractiveIndex: 1.52,
      angleDeg: 0,
    },
    ports: [],
  },
  {
    kind: "convex_lens",
    discipline: "physics",
    name: "Optical Lens",
    shortDesc: "Converging or diverging lens with tunable focal length",
    defaultWidth: 28,
    defaultHeight: 110,
    accentHex: "#93c5fd",
    defaultParams: {
      focalLengthPx: 140,
      angleDeg: 0,
    },
    ports: [],
  },
  {
    kind: "dc_battery",
    discipline: "physics",
    name: "DC Power Supply",
    shortDesc: "Regulated voltage source for breadboard circuits",
    defaultWidth: 84,
    defaultHeight: 56,
    accentHex: "#fbbf24",
    defaultParams: {
      voltageV: 12.0,
      resistanceOhm: 0.4,
    },
    ports: [
      { id: "elec_out", label: "V+", direction: "out", signalType: "electrical", offsetX: 0.5, offsetY: 0 },
      { id: "elec_in", label: "GND", direction: "in", signalType: "electrical", offsetX: -0.5, offsetY: 0 },
    ],
  },
  {
    kind: "resistor_load",
    discipline: "physics",
    name: "Resistor / Heater",
    shortDesc: "Ohmic load converting electrical power into Joule heat",
    defaultWidth: 96,
    defaultHeight: 46,
    accentHex: "#fb923c",
    defaultParams: {
      resistanceOhm: 12.0,
      emitsHeat: true,
    },
    ports: [
      { id: "elec_in", label: "In", direction: "in", signalType: "electrical", offsetX: -0.5, offsetY: 0 },
      { id: "elec_out", label: "Out", direction: "out", signalType: "electrical", offsetX: 0.5, offsetY: 0 },
      { id: "therm_out", label: "Heat", direction: "out", signalType: "thermal", offsetX: 0, offsetY: -0.5 },
    ],
  },
  {
    kind: "circuit_switch",
    discipline: "physics",
    name: "Knife Switch",
    shortDesc: "Toggleable circuit breaker for live loop control",
    defaultWidth: 74,
    defaultHeight: 40,
    accentHex: "#94a3b8",
    defaultParams: {
      switchClosed: true,
    },
    ports: [
      { id: "elec_in", label: "In", direction: "in", signalType: "electrical", offsetX: -0.5, offsetY: 0 },
      { id: "elec_out", label: "Out", direction: "out", signalType: "electrical", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "magnetic_coil",
    discipline: "physics",
    name: "Solenoid Coil",
    shortDesc: "Electromagnet generating B-field proportional to turns & current",
    defaultWidth: 92,
    defaultHeight: 54,
    accentHex: "#c084fc",
    defaultParams: {
      coilTurns: 120,
      currentA: 2.5,
      resistanceOhm: 4.0,
    },
    ports: [
      { id: "elec_in", label: "In", direction: "in", signalType: "electrical", offsetX: -0.5, offsetY: 0 },
      { id: "elec_out", label: "Out", direction: "out", signalType: "electrical", offsetX: 0.5, offsetY: 0 },
    ],
  },

  // CHEMISTRY
  {
    kind: "reaction_beaker",
    discipline: "chemistry",
    name: "Reaction Beaker",
    shortDesc: "Thermodynamic vessel with pH indicators, boiling & precipitates",
    defaultWidth: 118,
    defaultHeight: 136,
    accentHex: "#10b981",
    defaultParams: {
      volumeMl: 250,
      initialTempC: 24,
      reagentA: "HCl",
      reagentB: "NaOH",
      molarityA: 1.0,
      molarityB: 0.8,
      indicatorType: "universal",
      boilingPointC: 100,
    },
    ports: [
      { id: "therm_in", label: "Heat In", direction: "in", signalType: "thermal", offsetX: 0, offsetY: 0.5 },
      { id: "chem_in", label: "Drip In", direction: "in", signalType: "chemical", offsetX: 0, offsetY: -0.5 },
      { id: "data_out", label: "pH/Temp", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "bunsen_burner",
    discipline: "chemistry",
    name: "Bunsen Burner",
    shortDesc: "Adjustable thermal source transferring heat to vessels above",
    defaultWidth: 84,
    defaultHeight: 74,
    accentHex: "#f59e0b",
    defaultParams: {
      burnerOn: true,
      flamePowerW: 450,
    },
    ports: [
      { id: "therm_out", label: "Heat Out", direction: "out", signalType: "thermal", offsetX: 0, offsetY: -0.5 },
    ],
  },
  {
    kind: "gas_chamber",
    discipline: "chemistry",
    name: "Ideal Gas Piston",
    shortDesc: "Sealed cylinder obeying PV = nRT with movable piston",
    defaultWidth: 116,
    defaultHeight: 146,
    accentHex: "#2dd4bf",
    defaultParams: {
      molesGas: 0.08,
      volumeMl: 1000,
      initialTempC: 25,
      pistonMovable: true,
    },
    ports: [
      { id: "therm_in", label: "Heat In", direction: "in", signalType: "thermal", offsetX: 0, offsetY: 0.5 },
      { id: "data_out", label: "PV=nRT", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "reagent_dispenser",
    discipline: "chemistry",
    name: "Burette Dispenser",
    shortDesc: "Controlled reagent dripper for titration and kinetics",
    defaultWidth: 74,
    defaultHeight: 110,
    accentHex: "#34d399",
    defaultParams: {
      dispenseReagent: "NaOH",
      molarityA: 1.5,
      dripRateMlPerSec: 4.0,
      dispenserActive: true,
    },
    ports: [
      { id: "chem_out", label: "Drip Out", direction: "out", signalType: "chemical", offsetX: 0, offsetY: 0.5 },
    ],
  },

  // BIOLOGY
  {
    kind: "petri_ecosystem",
    discipline: "biology",
    name: "Ecosystem Petri Dish",
    shortDesc: "Agent-based predator-prey & cellular evolution simulator",
    defaultWidth: 170,
    defaultHeight: 170,
    accentHex: "#4ade80",
    defaultParams: {
      initialPrey: 26,
      initialPredators: 6,
      carryingCapacity: 65,
      preyGrowthRate: 0.42,
      predationRate: 0.28,
      nutrientLevel: 80,
    },
    ports: [
      { id: "gen_in", label: "Gene Mod", direction: "in", signalType: "genetic", offsetX: -0.5, offsetY: 0 },
      { id: "therm_in", label: "Temp", direction: "in", signalType: "thermal", offsetX: 0, offsetY: 0.5 },
      { id: "data_out", label: "Pop/Gen", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "enzyme_reactor",
    discipline: "biology",
    name: "Enzyme Catalysis Well",
    shortDesc: "Michaelis-Menten kinetics with thermal & pH denaturation",
    defaultWidth: 132,
    defaultHeight: 122,
    accentHex: "#a3e635",
    defaultParams: {
      substrateConcMm: 40,
      enzymeConcUm: 12,
      optimalTempC: 37,
      optimalPh: 7.2,
      initialTempC: 37,
    },
    ports: [
      { id: "therm_in", label: "Heat In", direction: "in", signalType: "thermal", offsetX: 0, offsetY: 0.5 },
      { id: "gen_in", label: "Gene", direction: "in", signalType: "genetic", offsetX: -0.5, offsetY: 0 },
      { id: "data_out", label: "Rate", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "aquatic_plant",
    discipline: "biology",
    name: "Aquatic Plant (Elodea)",
    shortDesc: "Photosynthetic organism driven by incident light wavelength",
    defaultWidth: 112,
    defaultHeight: 132,
    accentHex: "#22c55e",
    defaultParams: {
      chlorophyllDensity: 0.85,
      ambientCO2Ppm: 420,
    },
    ports: [
      { id: "opt_in", label: "Light", direction: "in", signalType: "optical", offsetX: -0.5, offsetY: 0 },
      { id: "data_out", label: "O2 Rate", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "dna_splicer",
    discipline: "biology",
    name: "DNA Gene Splicer",
    shortDesc: "Codon transcription & Mendelian trait modifier node",
    defaultWidth: 146,
    defaultHeight: 96,
    accentHex: "#ec4899",
    defaultParams: {
      dnaSequence: "ATGGCTAGCAACTACGGCTAA",
      splicedGene: "GFP_Fluorescence",
      allelePair: "Aa x Aa",
    },
    ports: [
      { id: "gen_out", label: "Gene Signal", direction: "out", signalType: "genetic", offsetX: 0.5, offsetY: 0 },
    ],
  },

  // SENSORS & TELEMETRY
  {
    kind: "multimeter_probe",
    discipline: "sensors",
    name: "Digital Multimeter",
    shortDesc: "Measures voltage, current, and power from wired circuits",
    defaultWidth: 110,
    defaultHeight: 72,
    accentHex: "#eab308",
    defaultParams: {
      channelName: "Circuit V/I",
    },
    ports: [
      { id: "elec_in", label: "Probe", direction: "in", signalType: "electrical", offsetX: -0.5, offsetY: 0 },
      { id: "data_out", label: "Signal", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "ph_thermometer_probe",
    discipline: "sensors",
    name: "pH / Temp Sensor",
    shortDesc: "Reads live pH and temperature from wired chemical/bio nodes",
    defaultWidth: 112,
    defaultHeight: 72,
    accentHex: "#14b8a6",
    defaultParams: {
      channelName: "Vessel Probe",
    },
    ports: [
      { id: "data_in", label: "Probe", direction: "in", signalType: "data", offsetX: -0.5, offsetY: 0 },
      { id: "data_out", label: "Logger", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "motion_photogate",
    discipline: "sensors",
    name: "Motion Photogate",
    shortDesc: "Tracks velocity and kinetic energy of wired physics objects",
    defaultWidth: 108,
    defaultHeight: 70,
    accentHex: "#38bdf8",
    defaultParams: {
      channelName: "Kinematics",
    },
    ports: [
      { id: "mech_in", label: "Track", direction: "in", signalType: "mechanical", offsetX: -0.5, offsetY: 0 },
      { id: "data_out", label: "Logger", direction: "out", signalType: "data", offsetX: 0.5, offsetY: 0 },
    ],
  },
  {
    kind: "telemetry_oscilloscope",
    discipline: "sensors",
    name: "Telemetry Logger",
    shortDesc: "Routes wired probe signals directly to timeline charts & CSV",
    defaultWidth: 124,
    defaultHeight: 76,
    accentHex: "#06b6d4",
    defaultParams: {
      channelName: "Scope Ch-1",
    },
    ports: [
      { id: "data_in", label: "Signal In", direction: "in", signalType: "data", offsetX: -0.5, offsetY: 0 },
    ],
  },
];

export function createInitialNodeState(kind: ApparatusKind, params: SandboxNode["params"]): SandboxNodeState {
  const initialTemp = params.initialTempC ?? 22;
  const phA = params.reagentA ? REAGENT_PH_MAP[params.reagentA] : 7;
  const phB = params.reagentB ? REAGENT_PH_MAP[params.reagentB] : 7;
  const startPh = kind === "reaction_beaker" ? (phA + phB) / 2 : params.optimalPh ?? 7.0;

  return {
    vx: params.initialVx ?? 0,
    vy: params.initialVy ?? 0,
    speed: Math.hypot(params.initialVx ?? 0, params.initialVy ?? 0),
    ax: 0,
    ay: 0,
    forceMag: 0,
    kineticEnergyJ: 0,
    potentialEnergyJ: 0,
    angularVelocity: 0,
    pendulumAngleRad: ((params.initialAngleDeg ?? 35) * Math.PI) / 180,
    springExtensionPx: 28,
    voltageV: params.voltageV ?? 0,
    currentA: 0,
    powerW: 0,
    magneticFieldMt: 0,
    circuitClosed: params.switchClosed ?? true,
    tempC: initialTemp,
    ph: startPh,
    pressureAtm: 1.0,
    liquidVolumeMl: params.volumeMl ?? 250,
    gasMoles: params.molesGas ?? 0,
    precipitateMg: 0,
    reactionProgress: 0,
    reactionRateMolPerS: 0,
    boilingIntensity: 0,
    liquidColor: getIndicatorColor(startPh, params.indicatorType ?? "universal"),
    reactionEquation: "",
    particles: [],
    preyCount: params.initialPrey ?? 0,
    predatorCount: params.initialPredators ?? 0,
    generation: 1,
    avgTraitSize: 1.0,
    mutationDrift: 0,
    enzymeVelocity: 0,
    productConcMm: 0,
    denaturedPercent: 0,
    o2OutputRate: 0,
    glucoseRate: 0,
    photonFluxReceived: 0,
    mrnaSequence: "AUGGCUAGCAACUAC",
    gcContentPct: 52,
    agents: [],
    primaryValue: 0,
    primaryUnit: "",
    secondaryValue: 0,
    secondaryUnit: "",
    statusLabel: "Nominal",
    heatInputW: 0,
    activeCouplings: [],
  };
}

export function createNodeFromCatalog(
  kind: ApparatusKind,
  x: number,
  y: number,
  idOverride?: string,
  paramOverrides?: Partial<SandboxNode["params"]>,
  labelOverride?: string
): SandboxNode {
  const def = APPARATUS_CATALOG.find((item) => item.kind === kind)!;
  const mergedParams = { ...def.defaultParams, ...paramOverrides };
  return {
    id: idOverride ?? `${kind}_${Math.random().toString(36).slice(2, 8)}`,
    kind: def.kind,
    discipline: def.discipline,
    label: labelOverride ?? def.name,
    x,
    y,
    width: def.defaultWidth,
    height: def.defaultHeight,
    rotation: ((mergedParams.angleDeg ?? 0) * Math.PI) / 180,
    lockedInLabMode: false,
    ports: def.ports,
    params: mergedParams,
    state: createInitialNodeState(kind, mergedParams),
  };
}
