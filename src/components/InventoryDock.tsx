import React, { useMemo, useState } from "react";
import { Activity, Atom, Dna, FlaskConical, Lock, Plus, Search } from "lucide-react";
import { APPARATUS_CATALOG } from "../constants/catalog";
import { ApparatusKind, Discipline, WorkspaceMode } from "../types/sandbox";

interface InventoryDockProps {
  mode: WorkspaceMode;
  onAddItemCenter: (kind: ApparatusKind) => void;
}

const CATEGORY_TABS: { id: "all" | Discipline; label: string }[] = [
  { id: "all", label: "All" },
  { id: "physics", label: "Physics" },
  { id: "chemistry", label: "Chem" },
  { id: "biology", label: "Bio" },
  { id: "sensors", label: "Sensors" },
];

export const InventoryDock: React.FC<InventoryDockProps> = ({ mode, onAddItemCenter }) => {
  const [category, setCategory] = useState<"all" | Discipline>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return APPARATUS_CATALOG.filter((item) => {
      if (category !== "all" && item.discipline !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortDesc.toLowerCase().includes(q) ||
        item.discipline.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const disciplineIcon = (d: Discipline) => {
    switch (d) {
      case "physics":
        return <Atom className="w-3.5 h-3.5 text-sky-400" />;
      case "chemistry":
        return <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />;
      case "biology":
        return <Dna className="w-3.5 h-3.5 text-lime-400" />;
      case "sensors":
        return <Activity className="w-3.5 h-3.5 text-amber-400" />;
    }
  };

  return (
    <aside className="w-64 shrink-0 border-r border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] flex flex-col h-full select-none">
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-[#2a2a3b]">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Apparatus Shelf
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {filtered.length} items
          </span>
        </div>

        {/* Search */}
        <div className="relative mt-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter apparatus..."
            className="w-full h-7 pl-8 pr-2 rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-cyan-500"
          />
        </div>

        {/* Category Segmented Tabs */}
        <div className="grid grid-cols-5 gap-1 mt-2">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setCategory(t.id)}
              className={`py-1 rounded text-[11px] font-medium transition-colors ${
                category === t.id
                  ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e1e2e] border border-transparent"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {mode === "lab" && (
        <div className="mx-2.5 mt-2.5 px-2.5 py-2 rounded border border-amber-500/30 bg-amber-500/10 flex items-center gap-2 text-[11px] text-amber-600 dark:text-amber-300">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Lab Mode active. Switch to Builder Mode to drag new apparatus.</span>
        </div>
      )}

      {/* Inventory List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filtered.map((item) => {
          const disabled = mode === "lab";
          return (
            <div
              key={item.kind}
              draggable={!disabled}
              onDragStart={(e) => {
                if (disabled) return;
                e.dataTransfer.setData("application/omnilab-kind", item.kind);
                e.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => {
                if (!disabled) onAddItemCenter(item.kind);
              }}
              className={`group rounded-md border border-slate-200 dark:border-[#2a2a3b] bg-slate-50/70 dark:bg-[#1e1e2e]/70 p-2 transition-colors ${
                disabled
                  ? "opacity-55 cursor-not-allowed"
                  : "cursor-grab active:cursor-grabbing hover:border-cyan-500/60 hover:bg-white dark:hover:bg-[#252538]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {disciplineIcon(item.discipline)}
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {item.name}
                  </span>
                </div>
                {!disabled && (
                  <Plus className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-400 shrink-0" />
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {item.shortDesc}
              </p>
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span className="uppercase">{item.discipline}</span>
                <span>{item.ports.length} ports</span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
