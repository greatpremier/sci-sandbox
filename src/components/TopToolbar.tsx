import React from "react";
import {
  Atom,
  FileJson,
  FileText,
  FlaskConical,
  Lock,
  Moon,
  Sun,
  Trash2,
  Wrench,
} from "lucide-react";
import { useLabTheme } from "../context/ThemeContext";
import { LabPreset, WorkspaceMode } from "../types/sandbox";

interface TopToolbarProps {
  mode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  presets: LabPreset[];
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  onOpenSceneModal: () => void;
  onOpenReportModal: () => void;
  onClearCanvas: () => void;
  sceneName: string;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  mode,
  onChangeMode,
  presets,
  activePresetId,
  onSelectPreset,
  onOpenSceneModal,
  onOpenReportModal,
  onClearCanvas,
  sceneName,
}) => {
  const { isLight, toggleTheme } = useLabTheme();

  return (
    <header className="h-12 shrink-0 border-b border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] px-3 flex items-center justify-between gap-3 select-none">
      {/* Brand + Scene Name */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
            <Atom className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Sci Sandbox
          </span>
        </div>

        <span className="text-slate-300 dark:text-slate-600 text-xs shrink-0">/</span>

        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate max-w-[200px] hidden sm:inline">
          {sceneName}
        </span>
      </div>

      {/* Mode Switcher + Preset Selector */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center bg-slate-100 dark:bg-[#121212] border border-slate-200 dark:border-[#2a2a3b] rounded-md p-0.5">
          <button
            onClick={() => onChangeMode("builder")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              mode === "builder"
                ? "bg-white dark:bg-[#1e1e2e] text-cyan-600 dark:text-cyan-400 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Builder Mode</span>
          </button>
          <button
            onClick={() => onChangeMode("lab")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              mode === "lab"
                ? "bg-white dark:bg-[#1e1e2e] text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lab / Run Mode</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
          <select
            value={activePresetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            aria-label="Load Experiment Preset"
            className="h-7 max-w-[240px] rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] px-2 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.discipline.toUpperCase()}] {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenSceneModal}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1e1e2e] hover:border-cyan-500/60 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
        >
          <FileJson className="w-3.5 h-3.5 text-cyan-500" />
          <span className="hidden md:inline">JSON / Share</span>
        </button>

        <button
          onClick={onOpenReportModal}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1e1e2e] hover:border-emerald-500/60 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
        >
          <FileText className="w-3.5 h-3.5 text-emerald-500" />
          <span className="hidden md:inline">Lab Report</span>
        </button>

        {mode === "builder" && (
          <button
            onClick={onClearCanvas}
            title="Clear All Apparatus"
            className="flex items-center justify-center w-7 h-7 rounded-md border border-slate-200 dark:border-[#2a2a3b] text-slate-500 hover:text-rose-500 hover:border-rose-500/50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={toggleTheme}
          title={isLight ? "Switch to Dark Lab Mode" : "Switch to Light Lab Mode"}
          className="flex items-center justify-center w-7 h-7 rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 transition-colors"
        >
          {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
        </button>
      </div>
    </header>
  );
};
