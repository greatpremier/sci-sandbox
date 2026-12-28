import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLabTheme } from "../context/ThemeContext";
import { CouplingEvent, HistogramBin, TelemetrySample } from "../types/sandbox";

interface TelemetryDrawerProps {
  isPlaying: boolean;
  speed: number;
  simTime: number;
  hasBiologyEco: boolean;
  telemetryHistory: TelemetrySample[];
  histogramBins: HistogramBin[];
  histogramTitle: string;
  couplings: CouplingEvent[];
  onTogglePlay: () => void;
  onStepForward: () => void;
  onChangeSpeed: (speed: number) => void;
  onFastForwardGen: () => void;
  onResetScene: () => void;
  onExportCSV: () => void;
  onClearTelemetry: () => void;
}

const LINE_COLORS = ["#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#818cf8"];
const SPEED_OPTIONS = [0.1, 0.5, 1, 2, 5, 10];

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({
  isPlaying,
  speed,
  simTime,
  hasBiologyEco,
  telemetryHistory,
  histogramBins,
  histogramTitle,
  couplings,
  onTogglePlay,
  onStepForward,
  onChangeSpeed,
  onFastForwardGen,
  onResetScene,
  onExportCSV,
  onClearTelemetry,
}) => {
  const { isLight } = useLabTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<"charts" | "table" | "couplings">("charts");

  const channels = useMemo(() => {
    if (telemetryHistory.length === 0) return [];
    const last = telemetryHistory[telemetryHistory.length - 1];
    return Object.keys(last)
      .filter((k) => k !== "time")
      .slice(0, 5);
  }, [telemetryHistory]);

  return (
    <section
      className={`shrink-0 border-t border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] flex flex-col transition-all ${
        collapsed ? "h-10" : "h-56"
      }`}
    >
      {/* Timeline & Playback Control Bar */}
      <div className="h-10 shrink-0 px-3 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-[#2a2a3b] select-none">
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className={`flex items-center gap-1.5 h-7 px-3 rounded text-xs font-semibold transition-colors ${
              isPlaying
                ? "bg-amber-500/15 text-amber-500 border border-amber-500/35"
                : "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? "Pause" : "Run"}</span>
          </button>

          <button
            onClick={onStepForward}
            disabled={isPlaying}
            title="Step Forward (+1 frame)"
            className="flex items-center gap-1 h-7 px-2 rounded border border-slate-200 dark:border-[#2a2a3b] text-xs text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 disabled:opacity-40"
          >
            <StepForward className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Step</span>
          </button>

          <button
            onClick={onResetScene}
            title="Reset Simulation to Initial Conditions"
            className="flex items-center gap-1 h-7 px-2 rounded border border-slate-200 dark:border-[#2a2a3b] text-xs text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <div className="flex items-center bg-slate-100 dark:bg-[#121212] border border-slate-200 dark:border-[#2a2a3b] rounded p-0.5 ml-1">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                onClick={() => onChangeSpeed(sp)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  speed === sp
                    ? "bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 font-semibold"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          {hasBiologyEco && (
            <button
              onClick={onFastForwardGen}
              title="Time-lapse generation skipping"
              className="flex items-center gap-1 h-7 px-2.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-xs font-medium hover:bg-emerald-500/20"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>+Gen Skip</span>
            </button>
          )}
        </div>

        {/* Center Tabs */}
        <div className="flex items-center gap-1">
          {(
            [
              ["charts", "Live Charts"],
              ["table", `Data Logger (${telemetryHistory.length})`],
              ["couplings", `Couplings (${couplings.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                if (collapsed) setCollapsed(false);
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                tab === id && !collapsed
                  ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Right Elapsed Time + Export + Collapse */}
        <div className="flex items-center gap-2.5">
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            T+{simTime.toFixed(2)}s
          </div>
          <button
            onClick={onExportCSV}
            disabled={telemetryHistory.length === 0}
            className="flex items-center gap-1 h-7 px-2 rounded border border-slate-200 dark:border-[#2a2a3b] text-xs text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-cyan-500" />
            <span>CSV</span>
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#252536] text-slate-400"
            title={collapsed ? "Expand Telemetry Drawer" : "Collapse Telemetry Drawer"}
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Body */}
      {!collapsed && (
        <div className="flex-1 min-h-0 p-2.5 overflow-hidden">
          {tab === "charts" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 h-full">
              {/* Time-Series Line Chart */}
              <div className="lg:col-span-8 h-full rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50/50 dark:bg-[#121212] p-2 flex flex-col">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1 px-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    Real-Time Telemetry Channels
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[10px]">
                    {channels.map((ch, idx) => (
                      <span key={ch} style={{ color: LINE_COLORS[idx % LINE_COLORS.length] }}>
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={telemetryHistory}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isLight ? "#e2e8f0" : "#222230"}
                      />
                      <XAxis
                        dataKey="time"
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        stroke="#475569"
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        stroke="#475569"
                        width={42}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isLight ? "#ffffff" : "#1a1a24",
                          borderColor: isLight ? "#e2e8f0" : "#2a2a3b",
                          fontSize: "11px",
                        }}
                      />
                      {channels.map((ch, idx) => (
                        <Line
                          key={ch}
                          type="monotone"
                          dataKey={ch}
                          stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                          strokeWidth={1.8}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Distribution Histogram */}
              <div className="lg:col-span-4 h-full rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50/50 dark:bg-[#121212] p-2 flex flex-col">
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1 px-1 truncate">
                  {histogramTitle}
                </div>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={histogramBins}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isLight ? "#e2e8f0" : "#222230"}
                      />
                      <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} width={34} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isLight ? "#ffffff" : "#1a1a24",
                          borderColor: isLight ? "#e2e8f0" : "#2a2a3b",
                          fontSize: "11px",
                        }}
                      />
                      <Bar dataKey="count" fill="#06b6d4" isAnimationActive={false} radius={[2, 2, 0, 0]} />
                      {histogramBins[0]?.secondary !== undefined && (
                        <Bar dataKey="secondary" fill="#818cf8" isAnimationActive={false} radius={[2, 2, 0, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {tab === "table" && (
            <div className="h-full flex flex-col rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50/40 dark:bg-[#121212] overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-[#2a2a3b] text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Recorded Simulation Samples
                </span>
                <button
                  onClick={onClearTelemetry}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Log</span>
                </button>
              </div>
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-[#1a1a24] text-slate-500 border-b border-slate-200 dark:border-[#2a2a3b]">
                    <tr>
                      <th className="px-3 py-1.5">time (s)</th>
                      {channels.map((ch) => (
                        <th key={ch} className="px-3 py-1.5">
                          {ch}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-[#2a2a3b]/60">
                    {telemetryHistory
                      .slice()
                      .reverse()
                      .slice(0, 60)
                      .map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-100/50 dark:hover:bg-[#1e1e2e]/50">
                          <td className="px-3 py-1 text-cyan-500">{row.time.toFixed(2)}</td>
                          {channels.map((ch) => (
                            <td key={ch} className="px-3 py-1 text-slate-700 dark:text-slate-300">
                              {row[ch] ?? "-"}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "couplings" && (
            <div className="h-full overflow-y-auto rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50/40 dark:bg-[#121212] p-2.5">
              {couplings.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No active cross-system couplings detected yet. Place a Bunsen burner under a vessel, aim a laser through optics onto an Elodea plant, or wire a circuit/gene node.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {couplings.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] px-3 py-2 text-xs"
                    >
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {c.sourceLabel} -&gt; {c.targetLabel}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                        <span>{c.mechanism}</span>
                        <span className="text-cyan-500">{c.magnitude}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
