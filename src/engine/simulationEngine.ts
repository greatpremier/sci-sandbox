import Matter from "matter-js";
import {
  getIndicatorColor,
  REACTION_MATRIX,
  REAGENT_PH_MAP,
} from "../constants/catalog";
import {
  BioAgentState,
  CouplingEvent,
  EnvironmentConfig,
  HistogramBin,
  OpticalRaySegment,
  ParticleState,
  ReagentSpecies,
  SandboxNode,
  SandboxSceneJSON,
  SimulationSnapshot,
  TelemetrySample,
  WireConnection,
} from "../types/sandbox";

const PX_PER_METER = 60;
const R_GAS = 0.082057; // L * atm / (mol * K)

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function transcribeDnaToMrna(seq: string): { mrna: string; gcPct: number } {
  const clean = (seq || "ATGGCTAGC").toUpperCase().replace(/[^ATGC]/g, "");
  let mrna = "";
  let gc = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "G" || c === "C") gc++;
    if (c === "A") mrna += "U";
    else if (c === "T") mrna += "A";
    else if (c === "C") mrna += "G";
    else if (c === "G") mrna += "C";
  }
  const gcPct = clean.length > 0 ? (gc / clean.length) * 100 : 50;
  return { mrna: mrna || "AUG", gcPct };
}

function createInitialParticles(count: number, liquidColor: string): ParticleState[] {
  const arr: ParticleState[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: 0.12 + Math.random() * 0.76,
      y: 0.25 + Math.random() * 0.68,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      kind: "liquid",
      color: liquidColor,
    });
  }
  return arr;
}

function createInitialAgents(prey: number, pred: number, glowing: boolean): BioAgentState[] {
  const agents: BioAgentState[] = [];
  for (let i = 0; i < prey; i++) {
    const a = Math.random() * Math.PI * 2;
    agents.push({
      x: 0.15 + Math.random() * 0.7,
      y: 0.15 + Math.random() * 0.7,
      vx: Math.cos(a) * 0.18,
      vy: Math.sin(a) * 0.18,
      species: "prey",
      energy: 0.7 + Math.random() * 0.4,
      traitSize: 0.8 + Math.random() * 0.4,
      traitSpeed: 0.85 + Math.random() * 0.3,
      glowing,
    });
  }
  for (let i = 0; i < pred; i++) {
    const a = Math.random() * Math.PI * 2;
    agents.push({
      x: 0.15 + Math.random() * 0.7,
      y: 0.15 + Math.random() * 0.7,
      vx: Math.cos(a) * 0.22,
      vy: Math.sin(a) * 0.22,
      species: "predator",
      energy: 0.8 + Math.random() * 0.4,
      traitSize: 0.9 + Math.random() * 0.35,
      traitSpeed: 0.9 + Math.random() * 0.35,
      glowing: false,
    });
  }
  return agents;
}

export class SandboxSimulationEngine {
  private engine: Matter.Engine;
  private matterBodies: Map<string, Matter.Body> = new Map();
  private nodes: SandboxNode[] = [];
  private wires: WireConnection[] = [];
  private env: EnvironmentConfig;
  private simTime = 0;
  private tickCount = 0;
  private opticalRays: OpticalRaySegment[] = [];
  private couplings: CouplingEvent[] = [];

  constructor(initialScene: SandboxSceneJSON) {
    this.engine = Matter.Engine.create();
    this.env = structuredClone(initialScene.environment);
    this.loadScene(initialScene);
  }

  public loadScene(scene: SandboxSceneJSON): void {
    this.simTime = 0;
    this.tickCount = 0;
    this.env = structuredClone(scene.environment);
    this.nodes = structuredClone(scene.nodes);
    this.wires = structuredClone(scene.wires);
    this.opticalRays = [];
    this.couplings = [];
    this.rebuildMatterWorld();
    this.initializeNodeInternals();
  }

  public getEnvironment(): EnvironmentConfig {
    return this.env;
  }

  public updateEnvironment(nextEnv: EnvironmentConfig): void {
    this.env = structuredClone(nextEnv);
    this.engine.gravity.y = this.env.gravity / 9.81;
  }

  public syncStructure(nodes: SandboxNode[], wires: WireConnection[]): void {
    // Preserve live simulation states for existing nodes while adding/removing/updating params
    const existingMap = new Map(this.nodes.map((n) => [n.id, n]));
    const updatedNodes: SandboxNode[] = nodes.map((incoming) => {
      const prev = existingMap.get(incoming.id);
      if (!prev) {
        const cloned = structuredClone(incoming);
        this.initSingleNodeInternals(cloned);
        return cloned;
      }
      return {
        ...structuredClone(incoming),
        state: prev.state,
      };
    });
    this.nodes = updatedNodes;
    this.wires = structuredClone(wires);
    this.rebuildMatterWorld(true);
  }

  public updateNodeParams(nodeId: string, paramsPatch: Partial<SandboxNode["params"]>): void {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    node.params = { ...node.params, ...paramsPatch };

    if (paramsPatch.angleDeg !== undefined) {
      node.rotation = (paramsPatch.angleDeg * Math.PI) / 180;
    }

    const body = this.matterBodies.get(nodeId);
    if (body) {
      if (paramsPatch.friction !== undefined) body.friction = paramsPatch.friction;
      if (paramsPatch.restitution !== undefined) body.restitution = paramsPatch.restitution;
      if (paramsPatch.massKg !== undefined && !body.isStatic) {
        Matter.Body.setMass(body, Math.max(0.1, paramsPatch.massKg));
      }
      if (paramsPatch.angleDeg !== undefined) {
        Matter.Body.setAngle(body, (paramsPatch.angleDeg * Math.PI) / 180);
      }
      if (paramsPatch.lengthPx !== undefined && node.kind === "inclined_ramp") {
        node.width = paramsPatch.lengthPx;
        this.rebuildMatterWorld(true);
      }
      if (paramsPatch.initialVx !== undefined || paramsPatch.initialVy !== undefined) {
        Matter.Body.setVelocity(body, {
          x: ((node.params.initialVx ?? 0) * PX_PER_METER) / 60,
          y: ((node.params.initialVy ?? 0) * PX_PER_METER) / 60,
        });
      }
    }

    if (node.kind === "pendulum_assembly" && paramsPatch.initialAngleDeg !== undefined) {
      node.state.pendulumAngleRad = (paramsPatch.initialAngleDeg * Math.PI) / 180;
      node.state.angularVelocity = 0;
    }
    if (node.kind === "reaction_beaker") {
      if (paramsPatch.initialTempC !== undefined) {
        node.state.tempC = paramsPatch.initialTempC;
      }
      if (paramsPatch.volumeMl !== undefined) {
        node.state.liquidVolumeMl = paramsPatch.volumeMl;
      }
      if (paramsPatch.reagentA || paramsPatch.reagentB || paramsPatch.molarityA || paramsPatch.molarityB) {
        const phA = REAGENT_PH_MAP[node.params.reagentA ?? "H2O"];
        const phB = REAGENT_PH_MAP[node.params.reagentB ?? "H2O"];
        node.state.ph = (phA + phB) / 2;
        node.state.reactionProgress = 0;
        node.state.precipitateMg = 0;
      }
    }
    if (node.kind === "petri_ecosystem" && (paramsPatch.initialPrey !== undefined || paramsPatch.initialPredators !== undefined)) {
      node.state.agents = createInitialAgents(
        node.params.initialPrey ?? 20,
        node.params.initialPredators ?? 5,
        false
      );
      node.state.preyCount = node.params.initialPrey ?? 20;
      node.state.predatorCount = node.params.initialPredators ?? 5;
    }
  }

  public moveNode(nodeId: string, x: number, y: number, rotation?: number): void {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    node.x = x;
    node.y = y;
    if (rotation !== undefined) {
      node.rotation = rotation;
      node.params.angleDeg = Math.round((rotation * 180) / Math.PI);
    }
    const body = this.matterBodies.get(nodeId);
    if (body) {
      Matter.Body.setPosition(body, { x, y });
      if (rotation !== undefined) Matter.Body.setAngle(body, rotation);
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(body, 0);
    }
  }

  private initSingleNodeInternals(node: SandboxNode): void {
    if (node.kind === "reaction_beaker") {
      const phA = REAGENT_PH_MAP[node.params.reagentA ?? "H2O"];
      const phB = REAGENT_PH_MAP[node.params.reagentB ?? "H2O"];
      node.state.ph = (phA + phB) / 2;
      node.state.liquidColor = getIndicatorColor(
        node.state.ph,
        node.params.indicatorType ?? "universal"
      );
      node.state.particles = createInitialParticles(26, node.state.liquidColor);
    } else if (node.kind === "gas_chamber") {
      node.state.particles = createInitialParticles(30, "#2dd4bf").map((p) => ({
        ...p,
        kind: "gas",
        y: 0.2 + Math.random() * 0.72,
      }));
    } else if (node.kind === "petri_ecosystem") {
      node.state.agents = createInitialAgents(
        node.params.initialPrey ?? 24,
        node.params.initialPredators ?? 6,
        false
      );
      node.state.preyCount = node.params.initialPrey ?? 24;
      node.state.predatorCount = node.params.initialPredators ?? 6;
      node.state.generation = 1;
    } else if (node.kind === "dna_splicer") {
      const { mrna, gcPct } = transcribeDnaToMrna(node.params.dnaSequence ?? "ATGGCTAGC");
      node.state.mrnaSequence = mrna;
      node.state.gcContentPct = gcPct;
    }
  }

  private initializeNodeInternals(): void {
    for (const node of this.nodes) {
      this.initSingleNodeInternals(node);
    }
  }

  private rebuildMatterWorld(preserveVelocities = false): void {
    const prevVel = new Map<string, { vx: number; vy: number; av: number }>();
    if (preserveVelocities) {
      this.matterBodies.forEach((b, id) => {
        prevVel.set(id, { vx: b.velocity.x, vy: b.velocity.y, av: b.angularVelocity });
      });
    }

    Matter.World.clear(this.engine.world, false);
    this.matterBodies.clear();
    this.engine.gravity.y = this.env.gravity / 9.81;

    for (const node of this.nodes) {
      let body: Matter.Body | null = null;
      if (node.kind === "rigid_block") {
        body = Matter.Bodies.rectangle(node.x, node.y, node.width, node.height, {
          friction: node.params.friction ?? 0.25,
          restitution: node.params.restitution ?? 0.4,
          mass: Math.max(0.1, node.params.massKg ?? 2.0),
          frictionAir: Math.max(0.001, this.env.airDensity * 0.008),
          angle: node.rotation,
        });
      } else if (node.kind === "sphere_projectile") {
        body = Matter.Bodies.circle(node.x, node.y, node.width / 2, {
          friction: node.params.friction ?? 0.05,
          restitution: node.params.restitution ?? 0.88,
          mass: Math.max(0.1, node.params.massKg ?? 1.0),
          frictionAir: Math.max(0.001, this.env.airDensity * 0.006),
        });
      } else if (node.kind === "inclined_ramp") {
        const w = node.params.lengthPx ?? node.width;
        node.width = w;
        body = Matter.Bodies.rectangle(node.x, node.y, w, node.height, {
          isStatic: true,
          friction: node.params.friction ?? 0.15,
          restitution: node.params.restitution ?? 0.3,
          angle: ((node.params.angleDeg ?? 0) * Math.PI) / 180,
        });
      }

      if (body) {
        const old = prevVel.get(node.id);
        if (old) {
          Matter.Body.setVelocity(body, { x: old.vx, y: old.vy });
          Matter.Body.setAngularVelocity(body, old.av);
        } else if (!body.isStatic) {
          Matter.Body.setVelocity(body, {
            x: ((node.params.initialVx ?? 0) * PX_PER_METER) / 60,
            y: ((node.params.initialVy ?? 0) * PX_PER_METER) / 60,
          });
        }
        this.matterBodies.set(node.id, body);
        Matter.World.add(this.engine.world, body);
      }
    }
  }

  public step(dtSec: number, collectSnapshot = true): SimulationSnapshot | null {
    const dt = clamp(dtSec, 0.001, 0.05);
    this.simTime += dt;
    this.tickCount += 1;
    this.couplings = [];

    // Reset per-tick coupling accumulators
    for (const node of this.nodes) {
      node.state.heatInputW = 0;
      node.state.photonFluxReceived = 0;
      node.state.activeCouplings = [];
    }

    // 1. Matter.js rigid-body dynamics
    this.stepRigidBodies(dt);

    // 2. Pendulums & Springs
    this.stepOscillators(dt);

    // 3. Electrical circuits & Joule heating + Magnetic coils
    this.stepCircuits();

    // 4. Spatial & wired thermal coupling (Burners + Heaters -> Vessels)
    this.applyThermalCoupling();

    // 5. Wave Optics ray tracer (Lasers -> Prisms -> Lenses -> Plants)
    this.stepOptics();

    // 6. Chemistry & Thermodynamics (Beakers, Burettes, Gas Chambers)
    this.stepChemistry(dt);

    // 7. Biology (DNA Splicer -> Ecosystems, Enzymes, Aquatic Plants)
    this.stepBiology(dt);

    // 8. Sensors & Probes
    this.stepSensors();

    if (!collectSnapshot) return null;
    return this.buildSnapshot();
  }

  public fastForwardGenerations(steps: number): SimulationSnapshot {
    const bioNodes = this.nodes.filter((n) => n.kind === "petri_ecosystem");
    for (let i = 0; i < steps; i++) {
      this.simTime += 0.05;
      this.tickCount += 1;
      for (const node of bioNodes) {
        this.stepEcosystemOnly(node, 0.05, true);
      }
    }
    return this.buildSnapshot();
  }

  private stepRigidBodies(dt: number): void {
    Matter.Engine.update(this.engine, dt * 1000);
    for (const node of this.nodes) {
      const body = this.matterBodies.get(node.id);
      if (!body) continue;

      if (!body.isStatic) {
        // Gentle safety floor at y = 950 so projectiles stay inspectable
        if (body.position.y > 950) {
          Matter.Body.setPosition(body, { x: body.position.x, y: 950 });
          Matter.Body.setVelocity(body, {
            x: body.velocity.x * 0.85,
            y: -Math.abs(body.velocity.y) * (node.params.restitution ?? 0.5),
          });
        }
        node.x = body.position.x;
        node.y = body.position.y;
        node.rotation = body.angle;

        const vxMs = (body.velocity.x * 60) / PX_PER_METER;
        const vyMs = (body.velocity.y * 60) / PX_PER_METER;
        const speed = Math.hypot(vxMs, vyMs);
        const mass = node.params.massKg ?? 1;
        const prevVx = node.state.vx;
        const prevVy = node.state.vy;
        node.state.ax = (vxMs - prevVx) / dt;
        node.state.ay = (vyMs - prevVy) / dt;
        node.state.vx = vxMs;
        node.state.vy = vyMs;
        node.state.speed = speed;
        node.state.angularVelocity = body.angularVelocity;
        node.state.kineticEnergyJ = 0.5 * mass * speed * speed;
        const heightM = Math.max(0, (600 - node.y) / PX_PER_METER);
        node.state.potentialEnergyJ = mass * this.env.gravity * heightM;
        node.state.forceMag = mass * Math.hypot(node.state.ax, node.state.ay - this.env.gravity);
        node.state.primaryValue = speed;
        node.state.primaryUnit = "m/s";
        node.state.secondaryValue = node.state.kineticEnergyJ;
        node.state.secondaryUnit = "J";
      }
    }
  }

  private stepOscillators(dt: number): void {
    for (const node of this.nodes) {
      if (node.kind === "pendulum_assembly") {
        const L = Math.max(0.3, node.params.rodLengthM ?? 1.5);
        const g = this.env.gravity;
        const damping = node.params.damping ?? 0.01;
        let theta = node.state.pendulumAngleRad ?? ((node.params.initialAngleDeg ?? 35) * Math.PI) / 180;
        let omega = node.state.angularVelocity;
        const alpha = -(g / L) * Math.sin(theta) - damping * omega;
        omega += alpha * dt;
        theta += omega * dt;
        node.state.pendulumAngleRad = theta;
        node.state.angularVelocity = omega;
        const vLin = Math.abs(omega * L);
        const m = node.params.massKg ?? 1.5;
        node.state.vx = omega * L * Math.cos(theta);
        node.state.vy = omega * L * Math.sin(theta);
        node.state.speed = vLin;
        node.state.kineticEnergyJ = 0.5 * m * vLin * vLin;
        node.state.potentialEnergyJ = m * g * L * (1 - Math.cos(theta));
        node.state.primaryValue = (theta * 180) / Math.PI;
        node.state.primaryUnit = "deg";
        node.state.secondaryValue = vLin;
        node.state.secondaryUnit = "m/s";
      } else if (node.kind === "spring_oscillator") {
        const k = node.params.springConstant ?? 24;
        const m = Math.max(0.2, node.params.massKg ?? 1.2);
        const c = node.params.damping ?? 0.02;
        const eqPx = 75;
        let ext = node.state.springExtensionPx ?? 28;
        let v = node.state.vy;
        const xMeters = ext / PX_PER_METER;
        const accel = (-k * xMeters) / m - c * v + this.env.gravity * 0.15;
        v += accel * dt;
        ext += v * PX_PER_METER * dt;
        ext = clamp(ext, -45, 70);
        node.state.springExtensionPx = ext;
        node.state.vy = v;
        node.state.speed = Math.abs(v);
        node.state.kineticEnergyJ = 0.5 * m * v * v;
        node.state.potentialEnergyJ = 0.5 * k * (ext / PX_PER_METER) ** 2;
        node.state.primaryValue = ext + eqPx;
        node.state.primaryUnit = "px";
        node.state.secondaryValue = node.state.potentialEnergyJ;
        node.state.secondaryUnit = "J";
      }
    }
  }

  private stepCircuits(): void {
    const batteries = this.nodes.filter((n) => n.kind === "dc_battery");
    const resistors = this.nodes.filter((n) => n.kind === "resistor_load" || n.kind === "magnetic_coil");
    const switches = this.nodes.filter((n) => n.kind === "circuit_switch");

    // Reset electrical nodes
    for (const node of [...batteries, ...resistors, ...switches]) {
      node.state.currentA = 0;
      node.state.powerW = 0;
      node.state.circuitClosed = false;
      if (node.kind === "magnetic_coil") node.state.magneticFieldMt = 0;
    }

    if (batteries.length === 0) return;

    // Build adjacency over electrical wires
    const adj = new Map<string, Set<string>>();
    for (const w of this.wires) {
      if (w.signalType === "electrical") {
        if (!adj.has(w.fromNodeId)) adj.set(w.fromNodeId, new Set());
        if (!adj.has(w.toNodeId)) adj.set(w.toNodeId, new Set());
        adj.get(w.fromNodeId)!.add(w.toNodeId);
        adj.get(w.toNodeId)!.add(w.fromNodeId);
      }
    }

    for (const bat of batteries) {
      // BFS reachable electrical nodes
      const visited = new Set<string>([bat.id]);
      const queue = [bat.id];
      let openSwitchFound = false;

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const node = this.nodes.find((n) => n.id === cur);
        if (node?.kind === "circuit_switch" && node.params.switchClosed === false) {
          openSwitchFound = true;
          continue; // Open switch breaks conduction beyond it
        }
        const neighbors = adj.get(cur);
        if (!neighbors) continue;
        for (const nxt of neighbors) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }

      if (openSwitchFound) continue;

      const connectedLoads = resistors.filter((r) => visited.has(r.id));
      const totalR =
        (bat.params.resistanceOhm ?? 0.4) +
        connectedLoads.reduce((acc, r) => acc + Math.max(0.5, r.params.resistanceOhm ?? 10), 0);

      const V = bat.params.voltageV ?? 12;
      const I = connectedLoads.length > 0 ? V / totalR : 0;

      bat.state.voltageV = V;
      bat.state.currentA = I;
      bat.state.powerW = V * I;
      bat.state.circuitClosed = connectedLoads.length > 0;
      bat.state.primaryValue = I;
      bat.state.primaryUnit = "A";

      for (const load of connectedLoads) {
        const rOhm = Math.max(0.5, load.params.resistanceOhm ?? 10);
        const vDrop = I * rOhm;
        const pWatt = I * I * rOhm;
        load.state.voltageV = vDrop;
        load.state.currentA = I;
        load.state.powerW = pWatt;
        load.state.circuitClosed = true;
        load.state.primaryValue = pWatt;
        load.state.primaryUnit = "W";
        load.state.secondaryValue = I;
        load.state.secondaryUnit = "A";

        if (load.kind === "magnetic_coil") {
          const turns = load.params.coilTurns ?? 120;
          load.state.magneticFieldMt = 0.04 * turns * I; // calibrated mT display
          load.state.primaryValue = load.state.magneticFieldMt;
          load.state.primaryUnit = "mT";
        }
      }
    }
  }

  private applyThermalCoupling(): void {
    const heaters = this.nodes.filter(
      (n) =>
        (n.kind === "bunsen_burner" && n.params.burnerOn) ||
        (n.kind === "resistor_load" && n.params.emitsHeat && n.state.powerW > 0.5)
    );
    const vessels = this.nodes.filter(
      (n) =>
        n.kind === "reaction_beaker" ||
        n.kind === "gas_chamber" ||
        n.kind === "enzyme_reactor" ||
        n.kind === "petri_ecosystem"
    );

    for (const heater of heaters) {
      const heatPower =
        heater.kind === "bunsen_burner"
          ? heater.params.flamePowerW ?? 450
          : heater.state.powerW * 8; // Joule heating scaled for responsive lab heating

      heater.state.primaryValue = heatPower;
      heater.state.primaryUnit = "W";

      for (const vessel of vessels) {
        const dx = Math.abs(heater.x - vessel.x);
        const dy = heater.y - vessel.y; // positive if heater is below vessel
        const wired = this.wires.some(
          (w) => w.signalType === "thermal" && w.fromNodeId === heater.id && w.toNodeId === vessel.id
        );
        const spatiallyAbove = dx < 95 && dy > 20 && dy < 230;
        if (wired || spatiallyAbove) {
          vessel.state.heatInputW += heatPower;
          vessel.state.activeCouplings.push(`${heater.label} (+${heatPower.toFixed(0)}W)`);
          this.couplings.push({
            sourceLabel: heater.label,
            targetLabel: vessel.label,
            mechanism: wired ? "Wired Thermal" : "Convection Flame",
            magnitude: `${heatPower.toFixed(0)} W`,
          });
        }
      }
    }
  }

  private stepOptics(): void {
    this.opticalRays = [];
    const lasers = this.nodes.filter((n) => n.kind === "laser_emitter");
    const prisms = this.nodes.filter((n) => n.kind === "optical_prism");
    const lenses = this.nodes.filter((n) => n.kind === "convex_lens");
    const plants = this.nodes.filter((n) => n.kind === "aquatic_plant");

    for (const laser of lasers) {
      const wavelength = laser.params.wavelengthNm ?? 532;
      const intensity = laser.params.intensity ?? 85;
      if (intensity <= 1) continue;

      const angle = laser.rotation;
      let ox = laser.x + Math.cos(angle) * (laser.width / 2);
      let oy = laser.y + Math.sin(angle) * (laser.width / 2);
      let dx = Math.cos(angle);
      let dy = Math.sin(angle);

      const visited = new Set<string>();
      for (let bounce = 0; bounce < 4; bounce++) {
        let bestT = 950;
        let hitKind: "prism" | "lens" | "plant" | null = null;
        let hitNode: SandboxNode | null = null;

        // Check prisms
        for (const p of prisms) {
          if (visited.has(p.id)) continue;
          const t = this.rayCircleApprox(ox, oy, dx, dy, p.x, p.y, p.width * 0.45);
          if (t !== null && t > 8 && t < bestT) {
            bestT = t;
            hitKind = "prism";
            hitNode = p;
          }
        }
        // Check lenses
        for (const l of lenses) {
          if (visited.has(l.id)) continue;
          const t = this.rayRectApprox(ox, oy, dx, dy, l.x, l.y, l.width, l.height);
          if (t !== null && t > 8 && t < bestT) {
            bestT = t;
            hitKind = "lens";
            hitNode = l;
          }
        }
        // Check aquatic plants
        for (const pl of plants) {
          const t = this.rayRectApprox(ox, oy, dx, dy, pl.x, pl.y, pl.width, pl.height);
          if (t !== null && t > 8 && t < bestT) {
            bestT = t;
            hitKind = "plant";
            hitNode = pl;
          }
        }

        const hx = ox + dx * bestT;
        const hy = oy + dy * bestT;
        this.opticalRays.push({
          x1: ox,
          y1: oy,
          x2: hx,
          y2: hy,
          wavelengthNm: wavelength,
          intensity,
        });

        if (!hitNode || !hitKind) break;
        visited.add(hitNode.id);

        if (hitKind === "prism") {
          // Cauchy dispersion: shorter wavelengths bend more strongly downward
          const nBase = hitNode.params.refractiveIndex ?? 1.52;
          const nDisp = nBase + 4800 / (wavelength * wavelength);
          const deflectionRad = (nDisp - 1.0) * 0.42;
          const curAngle = Math.atan2(dy, dx) + deflectionRad;
          ox = hx;
          oy = hy;
          dx = Math.cos(curAngle);
          dy = Math.sin(curAngle);
          this.couplings.push({
            sourceLabel: laser.label,
            targetLabel: hitNode.label,
            mechanism: "Snell Dispersion",
            magnitude: `n=${nDisp.toFixed(3)}`,
          });
        } else if (hitKind === "lens") {
          const f = hitNode.params.focalLengthPx ?? 140;
          const offsetY = hy - hitNode.y;
          const bendAngle = -Math.atan2(offsetY, f) * 0.9;
          const curAngle = Math.atan2(dy, dx) + bendAngle;
          ox = hx;
          oy = hy;
          dx = Math.cos(curAngle);
          dy = Math.sin(curAngle);
          this.couplings.push({
            sourceLabel: laser.label,
            targetLabel: hitNode.label,
            mechanism: "Lens Refraction",
            magnitude: `f=${f}px`,
          });
        } else if (hitKind === "plant") {
          // Photosynthetic action spectrum peaks at 440nm (blue) and 660nm (red)
          const bluePeak = Math.exp(-((wavelength - 440) ** 2) / (2 * 38 ** 2));
          const redPeak = Math.exp(-((wavelength - 660) ** 2) / (2 * 38 ** 2));
          const actionEff = 0.14 + 0.86 * Math.max(bluePeak, redPeak);
          hitNode.state.photonFluxReceived += intensity * actionEff;
          hitNode.state.activeCouplings.push(`${laser.label} (${wavelength}nm)`);
          this.couplings.push({
            sourceLabel: laser.label,
            targetLabel: hitNode.label,
            mechanism: "Photosynthetic Photon Flux",
            magnitude: `${(intensity * actionEff).toFixed(1)} uE`,
          });
          break;
        }
      }
    }
  }

  private rayCircleApprox(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    cx: number,
    cy: number,
    r: number
  ): number | null {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / 2;
    return t > 0 ? t : null;
  }

  private rayRectApprox(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ): number | null {
    const minX = rx - rw / 2;
    const maxX = rx + rw / 2;
    const minY = ry - rh / 2;
    const maxY = ry + rh / 2;
    const invDx = dx === 0 ? 1e9 : 1 / dx;
    const invDy = dy === 0 ? 1e9 : 1 / dy;
    const t1 = (minX - ox) * invDx;
    const t2 = (maxX - ox) * invDx;
    const t3 = (minY - oy) * invDy;
    const t4 = (maxY - oy) * invDy;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax) return null;
    return tmin > 0 ? tmin : tmax;
  }

  private stepChemistry(dt: number): void {
    // 1. Burette Dispensers dripping into beakers below or wired
    const dispensers = this.nodes.filter((n) => n.kind === "reagent_dispenser" && n.params.dispenserActive);
    const beakers = this.nodes.filter((n) => n.kind === "reaction_beaker");

    for (const disp of dispensers) {
      const dripVol = (disp.params.dripRateMlPerSec ?? 3) * dt;
      const dispReagent = disp.params.dispenseReagent ?? "NaOH";
      const dispMolarity = disp.params.molarityA ?? 1.5;

      for (const b of beakers) {
        const wired = this.wires.some(
          (w) => w.signalType === "chemical" && w.fromNodeId === disp.id && w.toNodeId === b.id
        );
        const directlyAbove = Math.abs(disp.x - b.x) < 75 && b.y - disp.y > 40 && b.y - disp.y < 240;
        if (wired || directlyAbove) {
          b.state.liquidVolumeMl = Math.min(500, b.state.liquidVolumeMl + dripVol);
          b.params.reagentB = dispReagent;
          const targetPh = REAGENT_PH_MAP[dispReagent];
          // Titration shift toward target reagent pH
          const shiftRate = (dripVol * dispMolarity) / Math.max(40, b.state.liquidVolumeMl);
          b.state.ph = clamp(b.state.ph + (targetPh - b.state.ph) * shiftRate * 3.8, 0.5, 13.8);
          b.state.activeCouplings.push(`${disp.label} (+${dispReagent})`);
          this.couplings.push({
            sourceLabel: disp.label,
            targetLabel: b.label,
            mechanism: "Reagent Titration",
            magnitude: `${(disp.params.dripRateMlPerSec ?? 3).toFixed(1)} mL/s`,
          });
        }
      }
    }

    // 2. Reaction Beakers
    for (const b of beakers) {
      const vol = Math.max(20, b.state.liquidVolumeMl);
      const heatCap = vol * 4.184; // J/K
      const cooling = (b.state.tempC - this.env.ambientTempC) * 4.5;
      let dTemp = ((b.state.heatInputW - cooling) / heatCap) * dt * 2.2;

      const boilPt = b.params.boilingPointC ?? 100;
      const regA = b.params.reagentA ?? "HCl";
      const regB = b.params.reagentB ?? "NaOH";

      const rule = REACTION_MATRIX.find(
        (r) => (r.reagentA === regA && r.reagentB === regB) || (r.reagentA === regB && r.reagentB === regA)
      );

      let rxnRate = 0;
      if (rule && b.state.reactionProgress < 0.995) {
        b.state.reactionEquation = rule.equation;
        const tempK = b.state.tempC + 273.15;
        const arrhenius = Math.exp(-3200 / tempK) * 18000;
        const concProduct = (b.params.molarityA ?? 1.0) * (b.params.molarityB ?? 0.8);
        const remaining = 1 - b.state.reactionProgress;
        rxnRate = clamp(arrhenius * concProduct * remaining * 0.14, 0.005, 0.25);
        b.state.reactionProgress = clamp(b.state.reactionProgress + rxnRate * dt, 0, 1);

        // Exothermic/endothermic feedback
        dTemp += (-rule.enthalpyDeltaKj * rxnRate * 3.0) / heatCap;

        if (rule.producesPrecipitate) {
          b.state.precipitateMg = Math.min(2500, b.state.precipitateMg + rxnRate * 650 * dt);
        }
        if (rule.producesGas) {
          b.state.gasMoles += rxnRate * 0.05 * dt;
        }
        // Gradual pH neutralization toward reaction bias
        b.state.ph = clamp(b.state.ph + (rule.productPhBias - b.state.ph) * rxnRate * dt * 0.65, 0.5, 13.8);
      } else if (!rule) {
        b.state.reactionEquation = `${regA}(aq) + ${regB}(aq) [Mixture]`;
      }

      b.state.tempC = clamp(b.state.tempC + dTemp, 0, boilPt + 8);
      b.state.reactionRateMolPerS = rxnRate;

      // Boiling & gas phase transition
      const boilFrac = clamp((b.state.tempC - (boilPt - 8)) / 10, 0, 1);
      b.state.boilingIntensity = boilFrac;
      if (boilFrac > 0.25 && b.state.liquidVolumeMl > 20) {
        b.state.liquidVolumeMl = Math.max(20, b.state.liquidVolumeMl - boilFrac * 1.4 * dt);
        b.state.gasMoles += boilFrac * 0.015 * dt;
      }

      b.state.liquidColor = getIndicatorColor(b.state.ph, b.params.indicatorType ?? "universal");
      b.state.primaryValue = b.state.ph;
      b.state.primaryUnit = "pH";
      b.state.secondaryValue = b.state.tempC;
      b.state.secondaryUnit = "°C";

      this.updateBeakerParticles(b, dt, rule?.producesPrecipitate ? rule.precipitateColor : null, rule?.producesGas ?? false);
    }

    // 3. Ideal Gas Chambers (PV = nRT)
    for (const g of this.nodes) {
      if (g.kind !== "gas_chamber") continue;
      const n = Math.max(0.01, g.params.molesGas ?? 0.08);
      const cooling = (g.state.tempC - this.env.ambientTempC) * 3.8;
      g.state.tempC = clamp(g.state.tempC + ((g.state.heatInputW - cooling) / 140) * dt * 2.5, -50, 450);
      const tempK = g.state.tempC + 273.15;
      const pExt = Math.max(0.2, this.env.atmosphericPressureAtm);

      if (g.params.pistonMovable) {
        const targetVolL = clamp((n * R_GAS * tempK) / pExt, 0.35, 3.8);
        const curVolL = Math.max(0.35, g.state.liquidVolumeMl / 1000);
        const nextVolL = curVolL + (targetVolL - curVolL) * Math.min(1, dt * 4);
        g.state.liquidVolumeMl = nextVolL * 1000;
        g.state.pressureAtm = (n * R_GAS * tempK) / nextVolL;
      } else {
        const fixedVolL = Math.max(0.35, (g.params.volumeMl ?? 1000) / 1000);
        g.state.liquidVolumeMl = fixedVolL * 1000;
        g.state.pressureAtm = (n * R_GAS * tempK) / fixedVolL;
      }
      g.state.primaryValue = g.state.pressureAtm;
      g.state.primaryUnit = "atm";
      g.state.secondaryValue = g.state.tempC;
      g.state.secondaryUnit = "°C";

      const speedScale = Math.sqrt(tempK / 295) * 0.55;
      for (const p of g.state.particles) {
        const mag = Math.max(0.05, Math.hypot(p.vx, p.vy));
        p.vx = (p.vx / mag) * speedScale;
        p.vy = (p.vy / mag) * speedScale;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const pistonTop = 0.14 + (1 - clamp(g.state.liquidVolumeMl / 3500, 0.15, 0.95)) * 0.45;
        if (p.x < 0.12 || p.x > 0.88) p.vx *= -1;
        if (p.y < pistonTop) {
          p.y = pistonTop;
          p.vy = Math.abs(p.vy);
        }
        if (p.y > 0.92) {
          p.y = 0.92;
          p.vy = -Math.abs(p.vy);
        }
        p.x = clamp(p.x, 0.12, 0.88);
      }
    }
  }

  private updateBeakerParticles(
    b: SandboxNode,
    dt: number,
    precipColor: string | null,
    producesGas: boolean
  ): void {
    const speedFactor = Math.sqrt((b.state.tempC + 273.15) / 295);
    const particles = b.state.particles;
    if (particles.length < 24) {
      b.state.particles = createInitialParticles(26, b.state.liquidColor);
    }

    for (const p of b.state.particles) {
      if (p.kind === "liquid") {
        p.color = b.state.liquidColor;
        p.x += p.vx * speedFactor * dt * 0.8;
        p.y += p.vy * speedFactor * dt * 0.8;
        if (p.x < 0.12 || p.x > 0.88) p.vx *= -1;
        if (p.y < 0.25 || p.y > 0.9) p.vy *= -1;
        p.x = clamp(p.x, 0.12, 0.88);
        p.y = clamp(p.y, 0.25, 0.9);
      } else if (p.kind === "bubble" || p.kind === "gas") {
        p.y -= (0.45 + b.state.boilingIntensity * 0.8) * dt;
        p.x += Math.sin(this.simTime * 6 + p.y * 12) * 0.12 * dt;
        if (p.y < 0.05) {
          p.y = 0.88;
          p.x = 0.18 + Math.random() * 0.64;
        }
      } else if (p.kind === "precipitate") {
        if (p.y < 0.91) p.y += 0.22 * dt;
      }
    }

    // Spawn transient bubbles or precipitates up to capped budget
    if ((b.state.boilingIntensity > 0.18 || (producesGas && b.state.reactionRateMolPerS > 0.01)) && particles.length < 44) {
      if (Math.random() < 0.35) {
        particles.push({
          x: 0.2 + Math.random() * 0.6,
          y: 0.86,
          vx: 0,
          vy: -0.5,
          kind: "bubble",
          color: "rgba(226, 232, 240, 0.85)",
        });
      }
    }
    if (precipColor && b.state.precipitateMg > 20 && particles.filter((p) => p.kind === "precipitate").length < 14) {
      if (Math.random() < 0.2) {
        particles.push({
          x: 0.16 + Math.random() * 0.68,
          y: 0.45 + Math.random() * 0.3,
          vx: 0,
          vy: 0.2,
          kind: "precipitate",
          color: precipColor,
        });
      }
    }
  }

  private stepBiology(dt: number): void {
    // 1. DNA Splicers
    const dnaNodes = this.nodes.filter((n) => n.kind === "dna_splicer");
    for (const dna of dnaNodes) {
      const { mrna, gcPct } = transcribeDnaToMrna(dna.params.dnaSequence ?? "ATGGCTAGC");
      dna.state.mrnaSequence = mrna;
      dna.state.gcContentPct = gcPct;
      dna.state.primaryValue = gcPct;
      dna.state.primaryUnit = "%GC";
    }

    // 2. Petri Ecosystems
    const ecosystems = this.nodes.filter((n) => n.kind === "petri_ecosystem");
    for (const eco of ecosystems) {
      this.stepEcosystemOnly(eco, dt, false);
    }

    // 3. Enzyme Reactors
    const enzymes = this.nodes.filter((n) => n.kind === "enzyme_reactor");
    for (const enz of enzymes) {
      const cooling = (enz.state.tempC - this.env.ambientTempC) * 3.5;
      enz.state.tempC = clamp(enz.state.tempC + ((enz.state.heatInputW - cooling) / 110) * dt * 2.2, 4, 95);

      const wiredGene = this.findConnectedGene(enz.id);
      const heatShockBonus = wiredGene === "HeatShock_HSP70" ? 14 : 0;
      const catalystBoost = wiredGene === "Enzyme_HyperCatalyst" ? 1.85 : 1.0;
      if (wiredGene && wiredGene !== "WildType") {
        enz.state.activeCouplings.push(`Gene: ${wiredGene}`);
      }

      const tOpt = (enz.params.optimalTempC ?? 37) + heatShockBonus;
      const phOpt = enz.params.optimalPh ?? 7.2;
      const s = enz.params.substrateConcMm ?? 40;
      const e = enz.params.enzymeConcUm ?? 12;
      const vmax = e * 2.4 * catalystBoost;
      const km = 15;
      const mmBase = (vmax * s) / (km + s);

      const tFactor = Math.exp(-((enz.state.tempC - tOpt) ** 2) / (2 * 11 ** 2));
      const phFactor = Math.exp(-((this.env.ambientPh - phOpt) ** 2) / (2 * 1.4 ** 2));

      if (enz.state.tempC > tOpt + 11) {
        enz.state.denaturedPercent = clamp(
          enz.state.denaturedPercent + (enz.state.tempC - (tOpt + 11)) * 1.6 * dt,
          0,
          100
        );
      } else {
        enz.state.denaturedPercent = Math.max(0, enz.state.denaturedPercent - 0.5 * dt);
      }

      const activeFrac = 1 - enz.state.denaturedPercent / 100;
      const vel = mmBase * tFactor * phFactor * activeFrac;
      enz.state.enzymeVelocity = vel;
      enz.state.productConcMm = Math.min(s * 2.5, enz.state.productConcMm + vel * dt * 0.2);
      enz.state.primaryValue = vel;
      enz.state.primaryUnit = "uM/s";
      enz.state.secondaryValue = enz.state.tempC;
      enz.state.secondaryUnit = "°C";
    }

    // 4. Aquatic Plants
    const plants = this.nodes.filter((n) => n.kind === "aquatic_plant");
    for (const pl of plants) {
      const ambientLight = 12; // subtle room light baseline
      const totalPhoton = ambientLight + pl.state.photonFluxReceived;
      const co2Factor = clamp((pl.params.ambientCO2Ppm ?? 420) / 450, 0.2, 2.0);
      const chloro = pl.params.chlorophyllDensity ?? 0.85;
      const o2Rate = (totalPhoton * chloro * co2Factor) / (28 + totalPhoton * 0.35) * 8.4;
      pl.state.o2OutputRate = o2Rate;
      pl.state.glucoseRate = o2Rate / 6;
      pl.state.primaryValue = o2Rate;
      pl.state.primaryUnit = "mL O2/hr";
    }
  }

  private findConnectedGene(targetNodeId: string): string | null {
    for (const w of this.wires) {
      if (w.signalType === "genetic" && w.toNodeId === targetNodeId) {
        const src = this.nodes.find((n) => n.id === w.fromNodeId);
        if (src?.kind === "dna_splicer") return src.params.splicedGene ?? "WildType";
      }
    }
    return null;
  }

  private stepEcosystemOnly(eco: SandboxNode, dt: number, fastMode: boolean): void {
    const wiredGene = this.findConnectedGene(eco.id);
    const glowing = wiredGene === "GFP_Fluorescence";
    const mitosisBoost = wiredGene === "Rapid_Mitosis" ? 1.75 : 1.0;
    if (wiredGene && wiredGene !== "WildType") {
      eco.state.activeCouplings.push(`Gene: ${wiredGene}`);
    }

    const mutRate = this.env.mutationRate;
    const cap = eco.params.carryingCapacity ?? 65;
    const growth = (eco.params.preyGrowthRate ?? 0.42) * mitosisBoost;
    const predRate = eco.params.predationRate ?? 0.28;
    const agents = eco.state.agents;

    const newborns: BioAgentState[] = [];
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      a.glowing = glowing && a.species === "prey";

      // Random steering + movement
      const jitter = (Math.random() - 0.5) * 1.4;
      const ang = Math.atan2(a.vy, a.vx) + jitter * dt * 4;
      const spd = (a.species === "predator" ? 0.24 : 0.17) * a.traitSpeed;
      a.vx = Math.cos(ang) * spd;
      a.vy = Math.sin(ang) * spd;
      a.x += a.vx * dt;
      a.y += a.vy * dt;

      // Circular petri dish boundary (center 0.5, 0.5 radius 0.43)
      const dx = a.x - 0.5;
      const dy = a.y - 0.5;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.42) {
        a.x = 0.5 + (dx / dist) * 0.41;
        a.y = 0.5 + (dy / dist) * 0.41;
        a.vx *= -1;
        a.vy *= -1;
      }

      if (a.species === "prey") {
        a.energy += growth * 0.45 * dt;
        if (a.energy > 1.35 && agents.length + newborns.length < cap) {
          a.energy *= 0.55;
          const mutSize = (Math.random() - 0.5) * mutRate * 2.2;
          const mutSpd = (Math.random() - 0.5) * mutRate * 2.2;
          newborns.push({
            x: a.x + (Math.random() - 0.5) * 0.04,
            y: a.y + (Math.random() - 0.5) * 0.04,
            vx: -a.vx,
            vy: -a.vy,
            species: "prey",
            energy: 0.65,
            traitSize: clamp(a.traitSize + mutSize, 0.5, 2.0),
            traitSpeed: clamp(a.traitSpeed + mutSpd, 0.5, 2.0),
            glowing,
          });
        }
      } else {
        a.energy -= 0.18 * a.traitSpeed * dt;
        // Predation search
        for (let j = agents.length - 1; j >= 0; j--) {
          if (i === j) continue;
          const target = agents[j];
          if (target.species === "prey") {
            const d2 = (a.x - target.x) ** 2 + (a.y - target.y) ** 2;
            if (d2 < 0.0055 * (1 + predRate)) {
              a.energy += 0.65;
              agents.splice(j, 1);
              if (j < i) i--;
              break;
            }
          }
        }
        if (a.energy > 1.6 && agents.length + newborns.length < cap) {
          a.energy *= 0.55;
          newborns.push({
            x: a.x,
            y: a.y,
            vx: -a.vx,
            vy: -a.vy,
            species: "predator",
            energy: 0.75,
            traitSize: clamp(a.traitSize + (Math.random() - 0.5) * mutRate, 0.6, 2.0),
            traitSpeed: clamp(a.traitSpeed + (Math.random() - 0.5) * mutRate, 0.6, 2.0),
            glowing: false,
          });
        } else if (a.energy <= 0.02) {
          agents.splice(i, 1);
        }
      }
    }

    for (const nb of newborns) agents.push(nb);

    // Prevent total extinction in closed sandbox unless extreme
    const preyNow = agents.filter((x) => x.species === "prey").length;
    const predNow = agents.filter((x) => x.species === "predator").length;
    if (preyNow < 3 && Math.random() < 0.15) {
      agents.push(...createInitialAgents(2, 0, glowing));
    }
    if (predNow < 1 && preyNow > 12 && Math.random() < 0.08) {
      agents.push(...createInitialAgents(0, 1, false));
    }

    eco.state.preyCount = agents.filter((x) => x.species === "prey").length;
    eco.state.predatorCount = agents.filter((x) => x.species === "predator").length;
    const avgSz =
      agents.length > 0 ? agents.reduce((acc, ag) => acc + ag.traitSize, 0) / agents.length : 1.0;
    eco.state.avgTraitSize = avgSz;
    eco.state.mutationDrift = Math.abs(avgSz - 1.0) * 100;
    if (fastMode || this.tickCount % 35 === 0) {
      eco.state.generation += 1;
    }
    eco.state.primaryValue = eco.state.preyCount;
    eco.state.primaryUnit = "prey";
    eco.state.secondaryValue = eco.state.predatorCount;
    eco.state.secondaryUnit = "pred";
  }

  private stepSensors(): void {
    for (const sensor of this.nodes) {
      if (sensor.discipline !== "sensors") continue;
      const incoming = this.wires.filter((w) => w.toNodeId === sensor.id);
      if (incoming.length === 0) {
        sensor.state.statusLabel = "Unwired";
        continue;
      }
      const src = this.nodes.find((n) => n.id === incoming[0].fromNodeId);
      if (!src) continue;
      sensor.state.statusLabel = "Active";
      sensor.state.primaryValue = src.state.primaryValue;
      sensor.state.primaryUnit = src.state.primaryUnit;
      sensor.state.secondaryValue = src.state.secondaryValue;
      sensor.state.secondaryUnit = src.state.secondaryUnit;
      sensor.state.voltageV = src.state.voltageV;
      sensor.state.currentA = src.state.currentA;
      sensor.state.powerW = src.state.powerW;
      sensor.state.tempC = src.state.tempC;
      sensor.state.ph = src.state.ph;
      sensor.state.speed = src.state.speed;
    }
  }

  public buildSnapshot(): SimulationSnapshot {
    const sample: TelemetrySample = { time: Number(this.simTime.toFixed(2)) };

    for (const node of this.nodes) {
      if (node.kind === "rigid_block" || node.kind === "sphere_projectile" || node.kind === "pendulum_assembly") {
        sample[`${node.label} (m/s)`] = Number(node.state.speed.toFixed(3));
      } else if (node.kind === "reaction_beaker") {
        sample[`${node.label} (pH)`] = Number(node.state.ph.toFixed(2));
        sample[`${node.label} (°C)`] = Number(node.state.tempC.toFixed(1));
      } else if (node.kind === "gas_chamber") {
        sample[`${node.label} (atm)`] = Number(node.state.pressureAtm.toFixed(3));
      } else if (node.kind === "resistor_load") {
        sample[`${node.label} (W)`] = Number(node.state.powerW.toFixed(2));
      } else if (node.kind === "petri_ecosystem") {
        sample[`Prey Pop`] = node.state.preyCount;
        sample[`Predator Pop`] = node.state.predatorCount;
      } else if (node.kind === "enzyme_reactor") {
        sample[`Enzyme Rate`] = Number(node.state.enzymeVelocity.toFixed(2));
        sample[`Enzyme °C`] = Number(node.state.tempC.toFixed(1));
      } else if (node.kind === "aquatic_plant") {
        sample[`O2 Rate`] = Number(node.state.o2OutputRate.toFixed(2));
      }
    }

    // Build dynamic histogram (Bio Trait Size OR Chem Molecular Energy OR Physics Energy)
    const { bins, title } = this.computeHistogram();

    return {
      simTime: this.simTime,
      tickCount: this.tickCount,
      nodes: structuredClone(this.nodes),
      opticalRays: [...this.opticalRays],
      couplings: [...this.couplings],
      telemetrySample: sample,
      histogramBins: bins,
      histogramTitle: title,
    };
  }

  private computeHistogram(): { bins: HistogramBin[]; title: string } {
    const eco = this.nodes.find((n) => n.kind === "petri_ecosystem");
    if (eco && eco.state.agents.length > 0) {
      const buckets = [0, 0, 0, 0, 0];
      const labels = ["0.5-0.8", "0.8-1.1", "1.1-1.4", "1.4-1.7", "1.7-2.0"];
      for (const a of eco.state.agents) {
        const idx = clamp(Math.floor((a.traitSize - 0.5) / 0.3), 0, 4);
        buckets[idx]++;
      }
      return {
        title: "Organism Trait Size Distribution (Gen " + eco.state.generation + ")",
        bins: labels.map((bucket, idx) => ({ bucket, count: buckets[idx] })),
      };
    }

    const chem = this.nodes.find((n) => n.kind === "reaction_beaker" || n.kind === "gas_chamber");
    if (chem && chem.state.particles.length > 0) {
      const buckets = [0, 0, 0, 0, 0];
      const labels = ["Low E", "Mod-Low", "Mean", "High", "Tail E"];
      const speedScale = Math.sqrt((chem.state.tempC + 273.15) / 295);
      for (const p of chem.state.particles) {
        const spd = Math.hypot(p.vx, p.vy) * speedScale;
        const idx = clamp(Math.floor(spd * 4.5), 0, 4);
        buckets[idx]++;
      }
      return {
        title: `Maxwell-Boltzmann Speed Distribution (${chem.state.tempC.toFixed(1)} °C)`,
        bins: labels.map((bucket, idx) => ({ bucket, count: buckets[idx] })),
      };
    }

    const phys = this.nodes.filter(
      (n) => n.kind === "rigid_block" || n.kind === "sphere_projectile" || n.kind === "pendulum_assembly"
    );
    if (phys.length > 0) {
      return {
        title: "Mechanical Energy Partition (KE vs PE in Joules)",
        bins: phys.map((n) => ({
          bucket: n.label.slice(0, 12),
          count: Number(n.state.kineticEnergyJ.toFixed(2)),
          secondary: Number(n.state.potentialEnergyJ.toFixed(2)),
        })),
      };
    }

    return {
      title: "Active System Telemetry Histogram",
      bins: [
        { bucket: "Ch 1", count: 0 },
        { bucket: "Ch 2", count: 0 },
      ],
    };
  }
}
