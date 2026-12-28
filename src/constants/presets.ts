import { LabPreset } from "../types/sandbox";
import { createNodeFromCatalog, DEFAULT_ENVIRONMENT } from "./catalog";

export const SANDBOX_PRESETS: LabPreset[] = [
  {
    id: "preset_physics_kinematics",
    name: "Inclined Plane, Collisions & Pendulum",
    discipline: "physics",
    summary:
      "Rigid-body block sliding down a low-friction ramp into an elastic sphere while a calibrated pendulum oscillates alongside.",
    scene: {
      version: "1.0",
      name: "Inclined Plane, Collisions & Pendulum",
      description: "Rigid-body dynamics, restitution collisions, and simple harmonic oscillation.",
      discipline: "physics",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [
        createNodeFromCatalog("inclined_ramp", 360, 340, "ramp_1", {
          angleDeg: 18,
          friction: 0.08,
          restitution: 0.35,
          lengthPx: 320,
        }, "Ramp (18 deg)"),
        createNodeFromCatalog("rigid_block", 260, 240, "block_1", {
          massKg: 2.5,
          friction: 0.08,
          restitution: 0.45,
          initialVx: 0.5,
          color: "#38bdf8",
        }, "Mass Block A"),
        createNodeFromCatalog("sphere_projectile", 520, 355, "sphere_1", {
          massKg: 1.0,
          friction: 0.04,
          restitution: 0.9,
          initialVx: 0,
          initialVy: 0,
          color: "#06b6d4",
        }, "Elastic Sphere"),
        createNodeFromCatalog("inclined_ramp", 500, 445, "floor_1", {
          angleDeg: 0,
          friction: 0.12,
          restitution: 0.5,
          lengthPx: 540,
        }, "Lab Bench Surface"),
        createNodeFromCatalog("pendulum_assembly", 760, 220, "pend_1", {
          rodLengthM: 1.6,
          massKg: 1.5,
          initialAngleDeg: 38,
          damping: 0.008,
        }, "Reference Pendulum"),
        createNodeFromCatalog("motion_photogate", 680, 360, "gate_1", {
          channelName: "Block Speed",
        }, "Photogate A"),
      ],
      wires: [
        {
          id: "w_kin_1",
          fromNodeId: "block_1",
          fromPortId: "mech_out",
          toNodeId: "gate_1",
          toPortId: "mech_in",
          signalType: "mechanical",
        },
      ],
    },
  },
  {
    id: "preset_physics_optics",
    name: "Optical Bench: Prism Dispersion & Lens",
    discipline: "physics",
    summary:
      "Tunable monochromatic laser refracting through a dispersive glass prism and converging lens onto an aquatic plant.",
    scene: {
      version: "1.0",
      name: "Optical Bench: Prism Dispersion & Lens",
      description: "Snell's law refraction, Cauchy wavelength dispersion, and lens focal convergence.",
      discipline: "physics",
      environment: {
        ...DEFAULT_ENVIRONMENT,
        overlays: { ...DEFAULT_ENVIRONMENT.overlays, opticalRays: true },
      },
      nodes: [
        createNodeFromCatalog("laser_emitter", 170, 280, "laser_1", {
          wavelengthNm: 455,
          intensity: 92,
          angleDeg: 0,
        }, "Tunable Laser"),
        createNodeFromCatalog("optical_prism", 380, 285, "prism_1", {
          refractiveIndex: 1.54,
          angleDeg: 0,
        }, "Crown Glass Prism"),
        createNodeFromCatalog("convex_lens", 575, 295, "lens_1", {
          focalLengthPx: 145,
          angleDeg: 0,
        }, "Converging Lens"),
        createNodeFromCatalog("aquatic_plant", 760, 305, "plant_opt", {
          chlorophyllDensity: 0.9,
          ambientCO2Ppm: 440,
        }, "Elodea Target"),
      ],
      wires: [],
    },
  },
  {
    id: "preset_physics_circuit_heat",
    name: "Breadboard Circuit & Joule Heating Beaker",
    discipline: "cross",
    summary:
      "DC battery powers an ohmic heating resistor wired to a live multimeter while thermally driving a chemical reaction beaker above.",
    scene: {
      version: "1.0",
      name: "Breadboard Circuit & Joule Heating Beaker",
      description: "Cross-disciplinary electrical Joule heating coupled to chemical reaction kinetics.",
      discipline: "cross",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [
        createNodeFromCatalog("dc_battery", 200, 390, "bat_1", {
          voltageV: 18,
          resistanceOhm: 0.5,
        }, "DC Supply (18V)"),
        createNodeFromCatalog("circuit_switch", 330, 390, "sw_1", {
          switchClosed: true,
        }, "Main Breaker"),
        createNodeFromCatalog("resistor_load", 480, 390, "res_1", {
          resistanceOhm: 3.5,
          emitsHeat: true,
        }, "Heating Coil"),
        createNodeFromCatalog("multimeter_probe", 640, 390, "dmm_1", {
          channelName: "Heater Power",
        }, "Multimeter"),
        createNodeFromCatalog("reaction_beaker", 480, 240, "beak_heat", {
          volumeMl: 200,
          initialTempC: 24,
          reagentA: "H2O2",
          reagentB: "H2O",
          molarityA: 1.2,
          molarityB: 1.0,
          indicatorType: "universal",
        }, "H2O2 Decomp Beaker"),
      ],
      wires: [
        {
          id: "w_c_1",
          fromNodeId: "bat_1",
          fromPortId: "elec_out",
          toNodeId: "sw_1",
          toPortId: "elec_in",
          signalType: "electrical",
        },
        {
          id: "w_c_2",
          fromNodeId: "sw_1",
          fromPortId: "elec_out",
          toNodeId: "res_1",
          toPortId: "elec_in",
          signalType: "electrical",
        },
        {
          id: "w_c_3",
          fromNodeId: "res_1",
          fromPortId: "elec_out",
          toNodeId: "dmm_1",
          toPortId: "elec_in",
          signalType: "electrical",
        },
      ],
    },
  },
  {
    id: "preset_chem_titration",
    name: "Acid-Base Titration & Boiling Reactor",
    discipline: "chemistry",
    summary:
      "Burette drips NaOH into an HCl reaction beaker with live pH indicator color shifts while a Bunsen burner heats toward boiling.",
    scene: {
      version: "1.0",
      name: "Acid-Base Titration & Boiling Reactor",
      description: "Acid-base neutralization, indicator color transition, and liquid-gas boiling dynamics.",
      discipline: "chemistry",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [
        createNodeFromCatalog("reagent_dispenser", 420, 145, "burette_1", {
          dispenseReagent: "NaOH",
          molarityA: 1.5,
          dripRateMlPerSec: 3.5,
          dispenserActive: true,
        }, "NaOH Burette"),
        createNodeFromCatalog("reaction_beaker", 420, 300, "beaker_1", {
          volumeMl: 220,
          initialTempC: 24,
          reagentA: "HCl",
          reagentB: "H2O",
          molarityA: 1.0,
          molarityB: 0.1,
          indicatorType: "universal",
          boilingPointC: 100,
        }, "Titration Flask"),
        createNodeFromCatalog("bunsen_burner", 420, 425, "burner_1", {
          burnerOn: false,
          flamePowerW: 520,
        }, "Bunsen Burner"),
        createNodeFromCatalog("ph_thermometer_probe", 640, 290, "probe_1", {
          channelName: "Titration pH/T",
        }, "pH & Temp Sensor"),
        createNodeFromCatalog("telemetry_oscilloscope", 820, 290, "scope_1", {
          channelName: "Flask Telemetry",
        }, "Telemetry Logger"),
      ],
      wires: [
        {
          id: "w_ch_1",
          fromNodeId: "burette_1",
          fromPortId: "chem_out",
          toNodeId: "beaker_1",
          toPortId: "chem_in",
          signalType: "chemical",
        },
        {
          id: "w_ch_2",
          fromNodeId: "beaker_1",
          fromPortId: "data_out",
          toNodeId: "probe_1",
          toPortId: "data_in",
          signalType: "data",
        },
        {
          id: "w_ch_3",
          fromNodeId: "probe_1",
          fromPortId: "data_out",
          toNodeId: "scope_1",
          toPortId: "data_in",
          signalType: "data",
        },
      ],
    },
  },
  {
    id: "preset_chem_gas_precip",
    name: "Ideal Gas Piston & Precipitation Matrix",
    discipline: "chemistry",
    summary:
      "Compare sealed PV=nRT gas expansion over a Bunsen burner alongside AgNO3 + NaCl silver chloride precipitation.",
    scene: {
      version: "1.0",
      name: "Ideal Gas Piston & Precipitation Matrix",
      description: "Thermodynamic gas piston displacement and solid precipitate settling.",
      discipline: "chemistry",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [
        createNodeFromCatalog("gas_chamber", 290, 260, "gas_1", {
          molesGas: 0.08,
          volumeMl: 1000,
          initialTempC: 25,
          pistonMovable: true,
        }, "Ideal Gas Chamber"),
        createNodeFromCatalog("bunsen_burner", 290, 395, "burner_gas", {
          burnerOn: true,
          flamePowerW: 480,
        }, "Gas Burner"),
        createNodeFromCatalog("reaction_beaker", 560, 285, "precip_flask", {
          volumeMl: 250,
          initialTempC: 26,
          reagentA: "AgNO3",
          reagentB: "NaCl",
          molarityA: 1.0,
          molarityB: 1.0,
          indicatorType: "bromothymol",
        }, "AgCl Precipitate Flask"),
        createNodeFromCatalog("ph_thermometer_probe", 760, 285, "probe_gas", {
          channelName: "Gas & Precip",
        }, "Chamber Sensor"),
      ],
      wires: [
        {
          id: "w_gp_1",
          fromNodeId: "gas_1",
          fromPortId: "data_out",
          toNodeId: "probe_gas",
          toPortId: "data_in",
          signalType: "data",
        },
      ],
    },
  },
  {
    id: "preset_bio_ecology_dna",
    name: "Predator-Prey Ecology & Gene Splicer",
    discipline: "biology",
    summary:
      "Agent-based Lotka-Volterra population ecosystem wired to a DNA Gene Splicer. Use Fast-Forward Generations to observe trait drift.",
    scene: {
      version: "1.0",
      name: "Predator-Prey Ecology & Gene Splicer",
      description: "Agent-based population ecology, hereditary mutation, and codon splicing.",
      discipline: "biology",
      environment: { ...DEFAULT_ENVIRONMENT, mutationRate: 0.05 },
      nodes: [
        createNodeFromCatalog("dna_splicer", 230, 285, "dna_1", {
          dnaSequence: "ATGGCTAGCAACTACGGCTAA",
          splicedGene: "GFP_Fluorescence",
          allelePair: "Aa x Aa",
        }, "DNA Gene Splicer"),
        createNodeFromCatalog("petri_ecosystem", 520, 285, "eco_1", {
          initialPrey: 28,
          initialPredators: 7,
          carryingCapacity: 68,
          preyGrowthRate: 0.45,
          predationRate: 0.26,
          nutrientLevel: 82,
        }, "Ecosystem Dish"),
        createNodeFromCatalog("telemetry_oscilloscope", 760, 285, "scope_bio", {
          channelName: "Population Telemetry",
        }, "Ecology Logger"),
      ],
      wires: [
        {
          id: "w_bio_1",
          fromNodeId: "dna_1",
          fromPortId: "gen_out",
          toNodeId: "eco_1",
          toPortId: "gen_in",
          signalType: "genetic",
        },
        {
          id: "w_bio_2",
          fromNodeId: "eco_1",
          fromPortId: "data_out",
          toNodeId: "scope_bio",
          toPortId: "data_in",
          signalType: "data",
        },
      ],
    },
  },
  {
    id: "preset_cross_bio_chem_phys",
    name: "Cross-Disciplinary: Photosynthesis & Enzyme Heat",
    discipline: "cross",
    summary:
      "Laser wavelength drives Elodea oxygen evolution while a Bunsen burner heats an enzyme catalysis well toward thermal denaturation.",
    scene: {
      version: "1.0",
      name: "Cross-Disciplinary: Photosynthesis & Enzyme Heat",
      description: "Physics optics + Biological photosynthesis + Thermodynamic enzyme denaturation.",
      discipline: "cross",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [
        createNodeFromCatalog("laser_emitter", 190, 210, "laser_photo", {
          wavelengthNm: 660,
          intensity: 90,
          angleDeg: 0,
        }, "660nm Red Laser"),
        createNodeFromCatalog("aquatic_plant", 440, 210, "plant_cross", {
          chlorophyllDensity: 0.92,
          ambientCO2Ppm: 480,
        }, "Elodea Photosynthesis"),
        createNodeFromCatalog("enzyme_reactor", 680, 240, "enz_cross", {
          substrateConcMm: 45,
          enzymeConcUm: 14,
          optimalTempC: 37,
          optimalPh: 7.2,
          initialTempC: 32,
        }, "Catalase Enzyme Well"),
        createNodeFromCatalog("bunsen_burner", 680, 380, "burn_cross", {
          burnerOn: true,
          flamePowerW: 300,
        }, "Thermal Burner"),
        createNodeFromCatalog("ph_thermometer_probe", 870, 240, "probe_cross", {
          channelName: "Enzyme Temp/Rate",
        }, "Bio-Thermal Probe"),
      ],
      wires: [
        {
          id: "w_x_1",
          fromNodeId: "enz_cross",
          fromPortId: "data_out",
          toNodeId: "probe_cross",
          toPortId: "data_in",
          signalType: "data",
        },
      ],
    },
  },
  {
    id: "preset_blank",
    name: "Blank Sandbox Workspace",
    discipline: "cross",
    summary: "Clean infinite canvas ready for custom multi-disciplinary experiments from scratch.",
    scene: {
      version: "1.0",
      name: "Blank Sandbox Workspace",
      description: "Empty Modular Scientific Sandbox canvas.",
      discipline: "cross",
      environment: { ...DEFAULT_ENVIRONMENT },
      nodes: [],
      wires: [],
    },
  },
];
