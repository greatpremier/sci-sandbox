import React, { useMemo } from "react";
import { Download, X } from "lucide-react";
import { CouplingEvent, SandboxNode, TelemetrySample } from "../types/sandbox";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sceneName: string;
  simTime: number;
  nodes: SandboxNode[];
  telemetryHistory: TelemetrySample[];
  couplings: CouplingEvent[];
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  sceneName,
  simTime,
  nodes,
  telemetryHistory,
  couplings,
}) => {
  const reportMarkdown = useMemo(() => {
    const channels =
      telemetryHistory.length > 0
        ? Object.keys(telemetryHistory[telemetryHistory.length - 1]).filter((k) => k !== "time")
        : [];

    const statsLines = channels.map((ch) => {
      const vals = telemetryHistory
        .map((r) => r[ch])
        .filter((v): v is number => typeof v === "number");
      if (vals.length === 0) return `- **${ch}**: No data`;
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const last = vals[vals.length - 1];
      return `- **${ch}**: Final = ${last.toFixed(3)}, Min = ${min.toFixed(3)}, Max = ${max.toFixed(3)}`;
    });

    const nodeLines = nodes.map(
      (n) =>
        `- **${n.label}** (${n.discipline}): ${n.state.primaryValue.toFixed(2)} ${n.state.primaryUnit}`
    );

    const couplingLines = couplings.map(
      (c) => `- ${c.sourceLabel} -> ${c.targetLabel} [${c.mechanism}: ${c.magnitude}]`
    );

    return `# Laboratory Telemetry Report: ${sceneName}

**Simulation Elapsed Time:** ${simTime.toFixed(2)} s
**Recorded Samples:** ${telemetryHistory.length}

## 1. Apparatus & Live States
${nodeLines.length > 0 ? nodeLines.join("\n") : "- No apparatus placed."}

## 2. Empirical Telemetry Summary
${statsLines.length > 0 ? statsLines.join("\n") : "- Run the simulation to record telemetry channels."}

## 3. Cross-System Couplings Observed
${couplingLines.length > 0 ? couplingLines.join("\n") : "- None active."}
`;
  }, [sceneName, simTime, nodes, telemetryHistory, couplings]);

  if (!isOpen) return null;

  const handleDownload = () => {
    const blob = new Blob([reportMarkdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2a2a3b] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Experiment Lab Report
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>
            <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-200">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 overflow-y-auto">
          <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#121212] p-3.5 rounded border border-slate-200 dark:border-[#2a2a3b]">
            {reportMarkdown}
          </pre>
        </div>
      </div>
    </div>
  );
};
