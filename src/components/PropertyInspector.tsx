import React from "react";
import { Copy, Link2, Lock, Sliders, Trash2, Unlock, Unlink } from "lucide-react";
import { REAGENT_PH_MAP } from "../constants/catalog";
import {
  EnvironmentConfig,
  IndicatorType,
  ReagentSpecies,
  SandboxNode,
  SplicedGeneType,
  WireConnection,
  WorkspaceMode,
} from "../types/sandbox";

interface PropertyInspectorProps {
  mode: WorkspaceMode;
  selectedNode: SandboxNode | null;
  allNodes: SandboxNode[];
  wires: WireConnection[];
  environment: EnvironmentConfig;
  onUpdateParams: (nodeId: string, patch: Partial<SandboxNode["params"]>) => void;
  onUpdateNodeMeta: (nodeId: string, patch: Partial<Pick<SandboxNode, "label" | "lockedInLabMode">>) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onUpdateEnvironment: (patch: Partial<EnvironmentConfig>) => void;
}

const REAGENTS: ReagentSpecies[] = ["H2O", "HCl", "NaOH", "AgNO3", "NaCl", "CuSO4", "CH3COOH", "NaHCO3", "H2O2"];
const INDICATORS: IndicatorType[] = ["universal", "phenolphthalein", "bromothymol", "litmus"];
const GENES: { id: SplicedGeneType; label: string }[] = [
  { id: "WildType", label: "Wild Type (Baseline)" },
  { id: "GFP_Fluorescence", label: "GFP Fluorescence (Glowing Cells)" },
  { id: "HeatShock_HSP70", label: "HSP70 Heat-Shock (+14°C Tolerance)" },
  { id: "Rapid_Mitosis", label: "Rapid Mitosis (+75% Division)" },
  { id: "Enzyme_HyperCatalyst", label: "Hyper-Catalyst (+85% Vmax)" },
];

export const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  mode,
  selectedNode,
  allNodes,
  wires,
  environment,
  onUpdateParams,
  onUpdateNodeMeta,
  onDeleteNode,
  onDuplicateNode,
  onDeleteWire,
  onUpdateEnvironment,
}) => {
  if (!selectedNode) {
    return (
      <aside className="w-72 shrink-0 border-l border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] flex flex-col h-full overflow-y-auto">
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#2a2a3b] flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5 text-cyan-500" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Global Environment
          </h2>
        </div>

        <div className="p-3.5 space-y-4 text-xs">
          <SliderField
            label="Gravity"
            value={environment.gravity}
            unit="m/s^2"
            min={0}
            max={25}
            step={0.1}
            onChange={(v) => onUpdateEnvironment({ gravity: v })}
          />
          <SliderField
            label="Ambient Temperature"
            value={environment.ambientTempC}
            unit="°C"
            min={-10}
            max={80}
            step={0.5}
            onChange={(v) => onUpdateEnvironment({ ambientTempC: v })}
          />
          <SliderField
            label="Atmospheric Pressure"
            value={environment.atmosphericPressureAtm}
            unit="atm"
            min={0.2}
            max={3.0}
            step={0.05}
            onChange={(v) => onUpdateEnvironment({ atmosphericPressureAtm: v })}
          />
          <SliderField
            label="Air / Medium Density"
            value={environment.airDensity}
            unit="kg/m^3"
            min={0}
            max={5}
            step={0.05}
            onChange={(v) => onUpdateEnvironment({ airDensity: v })}
          />
          <SliderField
            label="Ambient pH"
            value={environment.ambientPh}
            unit="pH"
            min={1}
            max={14}
            step={0.1}
            onChange={(v) => onUpdateEnvironment({ ambientPh: v })}
          />
          <SliderField
            label="Bio Mutation Rate"
            value={environment.mutationRate}
            unit="rate"
            min={0}
            max={0.25}
            step={0.005}
            onChange={(v) => onUpdateEnvironment({ mutationRate: v })}
          />

          <div className="pt-2 border-t border-slate-200 dark:border-[#2a2a3b] space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Canvas Calibration
            </p>
            <SliderField
              label="Snap Grid Size"
              value={environment.gridSize}
              unit="px"
              min={10}
              max={60}
              step={5}
              onChange={(v) => onUpdateEnvironment({ gridSize: v })}
            />
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-[#2a2a3b]">
            Click any apparatus node on the canvas to inspect its properties, live state telemetry, and signal wiring.
          </p>
        </div>
      </aside>
    );
  }

  const isLocked = mode === "lab" && selectedNode.lockedInLabMode;
  const nodeWires = wires.filter(
    (w) => w.fromNodeId === selectedNode.id || w.toNodeId === selectedNode.id
  );

  return (
    <aside className="w-72 shrink-0 border-l border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#2a2a3b] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-500">
            {selectedNode.discipline} · {selectedNode.kind.replace(/_/g, " ")}
          </span>
          <div className="flex items-center gap-1">
            {mode === "builder" && (
              <>
                <button
                  onClick={() =>
                    onUpdateNodeMeta(selectedNode.id, {
                      lockedInLabMode: !selectedNode.lockedInLabMode,
                    })
                  }
                  title={
                    selectedNode.lockedInLabMode
                      ? "Unlock in Lab Mode"
                      : "Lock variables in Lab Mode"
                  }
                  className={`p-1 rounded border text-xs ${
                    selectedNode.lockedInLabMode
                      ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                      : "border-slate-200 dark:border-[#2a2a3b] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {selectedNode.lockedInLabMode ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                </button>
                <button
                  onClick={() => onDuplicateNode(selectedNode.id)}
                  title="Duplicate Apparatus"
                  className="p-1 rounded border border-slate-200 dark:border-[#2a2a3b] text-slate-400 hover:text-cyan-400"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  onClick={() => onDeleteNode(selectedNode.id)}
                  title="Delete Apparatus"
                  className="p-1 rounded border border-slate-200 dark:border-[#2a2a3b] text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </div>

        <input
          type="text"
          disabled={mode === "lab"}
          value={selectedNode.label}
          onChange={(e) => onUpdateNodeMeta(selectedNode.id, { label: e.target.value })}
          className="w-full h-7 px-2 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500 disabled:opacity-70"
        />
      </div>

      {/* Live Telemetry Summary Box */}
      <div className="mx-3.5 mt-3 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase text-slate-400">
          <span>Live State</span>
          <span>
            ({Math.round(selectedNode.x)}, {Math.round(selectedNode.y)})
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
          <div>
            <div className="text-[10px] text-slate-400">Primary</div>
            <div className="text-sm font-semibold text-cyan-600 dark:text-cyan-400">
              {selectedNode.state.primaryValue.toFixed(2)}{" "}
              <span className="text-[10px] text-slate-400">{selectedNode.state.primaryUnit}</span>
            </div>
          </div>
          {selectedNode.state.secondaryUnit && (
            <div>
              <div className="text-[10px] text-slate-400">Secondary</div>
              <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                {selectedNode.state.secondaryValue.toFixed(2)}{" "}
                <span className="text-[10px] text-slate-400">{selectedNode.state.secondaryUnit}</span>
              </div>
            </div>
          )}
        </div>
        {selectedNode.state.activeCouplings.length > 0 && (
          <div className="pt-1 border-t border-slate-200 dark:border-[#2a2a3b] text-[10px] text-amber-500">
            Coupled: {selectedNode.state.activeCouplings.join(" · ")}
          </div>
        )}
      </div>

      {/* Context-Specific Controls */}
      <div className="p-3.5 space-y-3.5 text-xs">
        {isLocked && (
          <div className="px-2.5 py-1.5 rounded border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-500">
            Apparatus locked by instructor in Lab Mode.
          </div>
        )}

        {/* PHYSICS */}
        {(selectedNode.kind === "rigid_block" || selectedNode.kind === "sphere_projectile") && (
          <>
            <SliderField
              label="Mass"
              value={selectedNode.params.massKg ?? 2}
              unit="kg"
              min={0.2}
              max={20}
              step={0.1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { massKg: v })}
            />
            <SliderField
              label="Friction"
              value={selectedNode.params.friction ?? 0.2}
              unit="mu"
              min={0}
              max={1}
              step={0.02}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { friction: v })}
            />
            <SliderField
              label="Restitution (Bounce)"
              value={selectedNode.params.restitution ?? 0.5}
              unit="e"
              min={0}
              max={1}
              step={0.05}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { restitution: v })}
            />
            <SliderField
              label="Launch Velocity X"
              value={selectedNode.params.initialVx ?? 0}
              unit="m/s"
              min={-12}
              max={12}
              step={0.2}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { initialVx: v })}
            />
          </>
        )}

        {selectedNode.kind === "inclined_ramp" && (
          <>
            <SliderField
              label="Slope Angle"
              value={selectedNode.params.angleDeg ?? 18}
              unit="deg"
              min={-45}
              max={45}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { angleDeg: v })}
            />
            <SliderField
              label="Surface Friction"
              value={selectedNode.params.friction ?? 0.15}
              unit="mu"
              min={0}
              max={1}
              step={0.02}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { friction: v })}
            />
            <SliderField
              label="Ramp Length"
              value={selectedNode.params.lengthPx ?? 260}
              unit="px"
              min={120}
              max={640}
              step={10}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { lengthPx: v })}
            />
          </>
        )}

        {selectedNode.kind === "pendulum_assembly" && (
          <>
            <SliderField
              label="Rod Length"
              value={selectedNode.params.rodLengthM ?? 1.5}
              unit="m"
              min={0.4}
              max={3.0}
              step={0.1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { rodLengthM: v })}
            />
            <SliderField
              label="Release Angle"
              value={selectedNode.params.initialAngleDeg ?? 35}
              unit="deg"
              min={-80}
              max={80}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { initialAngleDeg: v })}
            />
            <SliderField
              label="Damping"
              value={selectedNode.params.damping ?? 0.01}
              unit="c"
              min={0}
              max={0.2}
              step={0.005}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { damping: v })}
            />
          </>
        )}

        {selectedNode.kind === "spring_oscillator" && (
          <>
            <SliderField
              label="Spring Constant (k)"
              value={selectedNode.params.springConstant ?? 24}
              unit="N/m"
              min={4}
              max={80}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { springConstant: v })}
            />
            <SliderField
              label="Attached Mass"
              value={selectedNode.params.massKg ?? 1.2}
              unit="kg"
              min={0.2}
              max={8}
              step={0.1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { massKg: v })}
            />
          </>
        )}

        {selectedNode.kind === "laser_emitter" && (
          <>
            <SliderField
              label="Wavelength"
              value={selectedNode.params.wavelengthNm ?? 532}
              unit="nm"
              min={380}
              max={750}
              step={2}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { wavelengthNm: v })}
            />
            <SliderField
              label="Intensity"
              value={selectedNode.params.intensity ?? 85}
              unit="%"
              min={0}
              max={100}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { intensity: v })}
            />
            <SliderField
              label="Beam Angle"
              value={selectedNode.params.angleDeg ?? 0}
              unit="deg"
              min={-60}
              max={60}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { angleDeg: v })}
            />
          </>
        )}

        {selectedNode.kind === "optical_prism" && (
          <SliderField
            label="Refractive Index (n)"
            value={selectedNode.params.refractiveIndex ?? 1.52}
            unit="n"
            min={1.1}
            max={2.4}
            step={0.02}
            disabled={isLocked}
            onChange={(v) => onUpdateParams(selectedNode.id, { refractiveIndex: v })}
          />
        )}

        {selectedNode.kind === "convex_lens" && (
          <SliderField
            label="Focal Length"
            value={selectedNode.params.focalLengthPx ?? 140}
            unit="px"
            min={50}
            max={350}
            step={5}
            disabled={isLocked}
            onChange={(v) => onUpdateParams(selectedNode.id, { focalLengthPx: v })}
          />
        )}

        {selectedNode.kind === "dc_battery" && (
          <SliderField
            label="Voltage Output"
            value={selectedNode.params.voltageV ?? 12}
            unit="V"
            min={1}
            max={36}
            step={0.5}
            disabled={isLocked}
            onChange={(v) => onUpdateParams(selectedNode.id, { voltageV: v })}
          />
        )}

        {selectedNode.kind === "resistor_load" && (
          <>
            <SliderField
              label="Resistance"
              value={selectedNode.params.resistanceOhm ?? 12}
              unit="Ohm"
              min={1}
              max={100}
              step={0.5}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { resistanceOhm: v })}
            />
            <label className="flex items-center justify-between py-1">
              <span className="text-slate-600 dark:text-slate-300">Emit Joule Heat</span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={selectedNode.params.emitsHeat ?? true}
                onChange={(e) => onUpdateParams(selectedNode.id, { emitsHeat: e.target.checked })}
                className="accent-cyan-500"
              />
            </label>
          </>
        )}

        {selectedNode.kind === "circuit_switch" && (
          <button
            disabled={isLocked}
            onClick={() =>
              onUpdateParams(selectedNode.id, { switchClosed: !selectedNode.params.switchClosed })
            }
            className={`w-full py-2 rounded font-medium border transition-colors ${
              selectedNode.params.switchClosed
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-500"
                : "bg-rose-500/15 border-rose-500/40 text-rose-500"
            }`}
          >
            {selectedNode.params.switchClosed ? "Switch CLOSED (Conducting)" : "Switch OPEN (Broken)"}
          </button>
        )}

        {selectedNode.kind === "magnetic_coil" && (
          <>
            <SliderField
              label="Coil Turns"
              value={selectedNode.params.coilTurns ?? 120}
              unit="N"
              min={20}
              max={500}
              step={10}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { coilTurns: v })}
            />
            <SliderField
              label="Coil Resistance"
              value={selectedNode.params.resistanceOhm ?? 4}
              unit="Ohm"
              min={1}
              max={50}
              step={0.5}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { resistanceOhm: v })}
            />
          </>
        )}

        {/* CHEMISTRY */}
        {selectedNode.kind === "reaction_beaker" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Reagent A</label>
                <select
                  disabled={isLocked}
                  value={selectedNode.params.reagentA ?? "HCl"}
                  onChange={(e) =>
                    onUpdateParams(selectedNode.id, { reagentA: e.target.value as ReagentSpecies })
                  }
                  className="w-full h-7 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-1.5 text-xs"
                >
                  {REAGENTS.map((r) => (
                    <option key={r} value={r}>
                      {r} (pH {REAGENT_PH_MAP[r]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Reagent B</label>
                <select
                  disabled={isLocked}
                  value={selectedNode.params.reagentB ?? "NaOH"}
                  onChange={(e) =>
                    onUpdateParams(selectedNode.id, { reagentB: e.target.value as ReagentSpecies })
                  }
                  className="w-full h-7 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-1.5 text-xs"
                >
                  {REAGENTS.map((r) => (
                    <option key={r} value={r}>
                      {r} (pH {REAGENT_PH_MAP[r]})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">pH Indicator</label>
              <select
                disabled={isLocked}
                value={selectedNode.params.indicatorType ?? "universal"}
                onChange={(e) =>
                  onUpdateParams(selectedNode.id, {
                    indicatorType: e.target.value as IndicatorType,
                  })
                }
                className="w-full h-7 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-2 text-xs"
              >
                {INDICATORS.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind.charAt(0).toUpperCase() + ind.slice(1)} Indicator
                  </option>
                ))}
              </select>
            </div>

            <SliderField
              label="Molarity A"
              value={selectedNode.params.molarityA ?? 1.0}
              unit="M"
              min={0.1}
              max={4.0}
              step={0.1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { molarityA: v })}
            />
            <SliderField
              label="Molarity B"
              value={selectedNode.params.molarityB ?? 0.8}
              unit="M"
              min={0.1}
              max={4.0}
              step={0.1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { molarityB: v })}
            />
            <SliderField
              label="Initial Temp"
              value={selectedNode.params.initialTempC ?? 24}
              unit="°C"
              min={5}
              max={110}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { initialTempC: v })}
            />

            {selectedNode.state.reactionEquation && (
              <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/30 font-mono text-[10px] text-emerald-500">
                {selectedNode.state.reactionEquation}
                <div className="mt-1 text-slate-400">
                  Progress: {(selectedNode.state.reactionProgress * 100).toFixed(0)}% · Precip:{" "}
                  {selectedNode.state.precipitateMg.toFixed(0)}mg
                </div>
              </div>
            )}
          </>
        )}

        {selectedNode.kind === "bunsen_burner" && (
          <>
            <button
              disabled={isLocked}
              onClick={() =>
                onUpdateParams(selectedNode.id, { burnerOn: !selectedNode.params.burnerOn })
              }
              className={`w-full py-2 rounded font-medium border transition-colors ${
                selectedNode.params.burnerOn
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-500"
                  : "bg-slate-500/10 border-slate-500/30 text-slate-400"
              }`}
            >
              {selectedNode.params.burnerOn ? "Burner ON (Heating)" : "Burner OFF"}
            </button>
            <SliderField
              label="Flame Power"
              value={selectedNode.params.flamePowerW ?? 450}
              unit="W"
              min={50}
              max={1200}
              step={25}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { flamePowerW: v })}
            />
          </>
        )}

        {selectedNode.kind === "gas_chamber" && (
          <>
            <SliderField
              label="Gas Amount (n)"
              value={selectedNode.params.molesGas ?? 0.08}
              unit="mol"
              min={0.02}
              max={0.25}
              step={0.01}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { molesGas: v })}
            />
            <label className="flex items-center justify-between py-1">
              <span className="text-slate-600 dark:text-slate-300">Movable Piston (Isobaric)</span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={selectedNode.params.pistonMovable ?? true}
                onChange={(e) => onUpdateParams(selectedNode.id, { pistonMovable: e.target.checked })}
                className="accent-cyan-500"
              />
            </label>
          </>
        )}

        {selectedNode.kind === "reagent_dispenser" && (
          <>
            <button
              disabled={isLocked}
              onClick={() =>
                onUpdateParams(selectedNode.id, {
                  dispenserActive: !selectedNode.params.dispenserActive,
                })
              }
              className={`w-full py-2 rounded font-medium border transition-colors ${
                selectedNode.params.dispenserActive
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-500"
                  : "bg-slate-500/10 border-slate-500/30 text-slate-400"
              }`}
            >
              {selectedNode.params.dispenserActive ? "Stopcock OPEN (Dripping)" : "Stopcock CLOSED"}
            </button>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Dispense Reagent</label>
              <select
                disabled={isLocked}
                value={selectedNode.params.dispenseReagent ?? "NaOH"}
                onChange={(e) =>
                  onUpdateParams(selectedNode.id, {
                    dispenseReagent: e.target.value as ReagentSpecies,
                  })
                }
                className="w-full h-7 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-2 text-xs"
              >
                {REAGENTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <SliderField
              label="Drip Rate"
              value={selectedNode.params.dripRateMlPerSec ?? 3.5}
              unit="mL/s"
              min={0.5}
              max={15}
              step={0.5}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { dripRateMlPerSec: v })}
            />
          </>
        )}

        {/* BIOLOGY */}
        {selectedNode.kind === "petri_ecosystem" && (
          <>
            <SliderField
              label="Prey Growth Rate"
              value={selectedNode.params.preyGrowthRate ?? 0.42}
              unit="r"
              min={0.1}
              max={1.2}
              step={0.05}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { preyGrowthRate: v })}
            />
            <SliderField
              label="Predation Rate"
              value={selectedNode.params.predationRate ?? 0.28}
              unit="a"
              min={0.05}
              max={1.0}
              step={0.05}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { predationRate: v })}
            />
            <SliderField
              label="Carrying Capacity"
              value={selectedNode.params.carryingCapacity ?? 65}
              unit="cells"
              min={20}
              max={120}
              step={5}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { carryingCapacity: v })}
            />
            <div className="p-2 rounded bg-slate-50 dark:bg-[#121212] border border-slate-200 dark:border-[#2a2a3b] font-mono text-[10px] space-y-0.5">
              <div>Generation: {selectedNode.state.generation}</div>
              <div>Mean Trait Size: {selectedNode.state.avgTraitSize.toFixed(3)}x</div>
              <div>Mutation Drift: {selectedNode.state.mutationDrift.toFixed(1)}%</div>
            </div>
          </>
        )}

        {selectedNode.kind === "enzyme_reactor" && (
          <>
            <SliderField
              label="Substrate [S]"
              value={selectedNode.params.substrateConcMm ?? 40}
              unit="mM"
              min={5}
              max={120}
              step={5}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { substrateConcMm: v })}
            />
            <SliderField
              label="Enzyme [E]"
              value={selectedNode.params.enzymeConcUm ?? 12}
              unit="uM"
              min={2}
              max={35}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { enzymeConcUm: v })}
            />
            <SliderField
              label="Optimal Temp"
              value={selectedNode.params.optimalTempC ?? 37}
              unit="°C"
              min={15}
              max={75}
              step={1}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { optimalTempC: v })}
            />
          </>
        )}

        {selectedNode.kind === "aquatic_plant" && (
          <>
            <SliderField
              label="Chlorophyll Density"
              value={selectedNode.params.chlorophyllDensity ?? 0.85}
              unit="idx"
              min={0.1}
              max={1.0}
              step={0.05}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { chlorophyllDensity: v })}
            />
            <SliderField
              label="Ambient CO2"
              value={selectedNode.params.ambientCO2Ppm ?? 420}
              unit="ppm"
              min={100}
              max={1200}
              step={20}
              disabled={isLocked}
              onChange={(v) => onUpdateParams(selectedNode.id, { ambientCO2Ppm: v })}
            />
          </>
        )}

        {selectedNode.kind === "dna_splicer" && (
          <>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Spliced Gene Cassette</label>
              <select
                disabled={isLocked}
                value={selectedNode.params.splicedGene ?? "GFP_Fluorescence"}
                onChange={(e) =>
                  onUpdateParams(selectedNode.id, {
                    splicedGene: e.target.value as SplicedGeneType,
                  })
                }
                className="w-full h-7 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-2 text-xs"
              >
                {GENES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Coding Sequence (5&apos;-3&apos;)</label>
              <input
                type="text"
                disabled={isLocked}
                value={selectedNode.params.dnaSequence ?? "ATGGCTAGC"}
                onChange={(e) =>
                  onUpdateParams(selectedNode.id, { dnaSequence: e.target.value.toUpperCase() })
                }
                className="w-full h-7 px-2 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] font-mono text-xs uppercase"
              />
            </div>
            <div className="p-2 rounded bg-pink-500/10 border border-pink-500/30 font-mono text-[10px] space-y-1">
              <div className="text-pink-400">mRNA: {selectedNode.state.mrnaSequence}</div>
              <div className="text-slate-400">
                GC Content: {selectedNode.state.gcContentPct.toFixed(1)}% · Mendelian Cross:{" "}
                {selectedNode.params.allelePair ?? "Aa x Aa"}
              </div>
              <div className="grid grid-cols-2 gap-1 pt-1 text-center text-[10px]">
                <div className="bg-black/20 rounded py-0.5">AA (25%)</div>
                <div className="bg-black/20 rounded py-0.5">Aa (50%)</div>
                <div className="bg-black/20 rounded py-0.5">Aa (Dom)</div>
                <div className="bg-black/20 rounded py-0.5">aa (25% Rec)</div>
              </div>
            </div>
          </>
        )}

        {/* Signal Wiring Connections */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#2a2a3b] space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1">
              <Link2 className="w-3 h-3" /> Signal Wires
            </span>
            <span className="font-mono">{nodeWires.length}</span>
          </div>
          {nodeWires.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              Drag from an output port dot to another apparatus input port in Builder Mode.
            </p>
          ) : (
            <div className="space-y-1">
              {nodeWires.map((w) => {
                const otherId = w.fromNodeId === selectedNode.id ? w.toNodeId : w.fromNodeId;
                const other = allNodes.find((n) => n.id === otherId);
                return (
                  <div
                    key={w.id}
                    className="flex items-center justify-between px-2 py-1 rounded bg-slate-50 dark:bg-[#121212] border border-slate-200 dark:border-[#2a2a3b] text-[11px]"
                  >
                    <span className="truncate">
                      {w.fromNodeId === selectedNode.id ? "-> " : "<- "}
                      {other?.label ?? otherId}
                    </span>
                    {mode === "builder" && (
                      <button
                        onClick={() => onDeleteWire(w.id)}
                        className="text-slate-400 hover:text-rose-400 ml-1"
                        title="Disconnect Wire"
                      >
                        <Unlink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (val: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  unit,
  min,
  max,
  step,
  disabled,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</span>
      <span className="text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
        {Number(value).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}{" "}
        <span className="text-slate-400">{unit}</span>
      </span>
    </div>
    <input
      type="range"
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full lab-slider disabled:opacity-45"
    />
  </div>
);
