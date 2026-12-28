import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FolderOpen, Link2, Save, Upload, X } from "lucide-react";
import { SandboxSceneJSON } from "../types/sandbox";

interface SceneModalProps {
  isOpen: boolean;
  onClose: () => void;
  scene: SandboxSceneJSON;
  savedTemplates: SandboxSceneJSON[];
  onLoadScene: (scene: SandboxSceneJSON) => void;
  onSaveTemplate: (name: string) => void;
  onDeleteTemplate: (name: string) => void;
}

export const SceneModal: React.FC<SceneModalProps> = ({
  isOpen,
  onClose,
  scene,
  savedTemplates,
  onLoadScene,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const [importText, setImportText] = useState("");
  const [templateName, setTemplateName] = useState(scene.name);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const jsonString = useMemo(() => {
    // Strip heavy transient particle/agent arrays when exporting lightweight schema
    const compact: SandboxSceneJSON = {
      ...scene,
      nodes: scene.nodes.map((n) => ({
        ...n,
        state: {
          ...n.state,
          particles: [],
          agents: [],
        },
      })),
    };
    return JSON.stringify(compact, null, 2);
  }, [scene]);

  if (!isOpen) return null;

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(jsonString);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${scene.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyShareUrl = async () => {
    try {
      const compact = JSON.stringify({
        ...scene,
        nodes: scene.nodes.map((n) => ({
          ...n,
          state: { ...n.state, particles: [], agents: [] },
        })),
      });
      const encoded = btoa(unescape(encodeURIComponent(compact)));
      const shareUrl = `${window.location.origin}${window.location.pathname}#scene=${encoded}`;
      window.location.hash = `scene=${encoded}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setErrorMsg("Scene too large for URL hash encoding. Use JSON download instead.");
    }
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText) as SandboxSceneJSON;
      if (!parsed.nodes || !parsed.environment) {
        setErrorMsg("Invalid sandbox JSON: missing nodes or environment.");
        return;
      }
      setErrorMsg(null);
      onLoadScene(parsed);
      onClose();
    } catch {
      setErrorMsg("Could not parse JSON. Verify syntax and try again.");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2a2a3b] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Scene Serialization, Templates & Sharing
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Save Template Locally */}
          <div className="rounded border border-slate-200 dark:border-[#2a2a3b] p-3 space-y-2 bg-slate-50/50 dark:bg-[#121212]">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              Save Custom Lab Template
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Template name..."
                className="flex-1 h-8 px-2.5 rounded border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24] text-xs"
              />
              <button
                onClick={() => {
                  if (templateName.trim()) onSaveTemplate(templateName.trim());
                }}
                className="flex items-center gap-1.5 h-8 px-3 rounded bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </div>

            {savedTemplates.length > 0 && (
              <div className="pt-2 space-y-1">
                <div className="text-[11px] text-slate-400">Saved Templates</div>
                {savedTemplates.map((tpl) => (
                  <div
                    key={tpl.name}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#2a2a3b] bg-white dark:bg-[#1a1a24]"
                  >
                    <span className="font-medium truncate">
                      {tpl.name} ({tpl.nodes.length} nodes)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onLoadScene(tpl);
                          onClose();
                        }}
                        className="flex items-center gap-1 text-cyan-500 hover:underline"
                      >
                        <FolderOpen className="w-3 h-3" /> Load
                      </button>
                      <button
                        onClick={() => onDeleteTemplate(tpl.name)}
                        className="text-rose-400 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Export / Share */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Export & Share Scene JSON
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyShareUrl}
                  className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2a2a3b] hover:border-cyan-500/60"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-cyan-500" />
                  )}
                  <span>{copiedUrl ? "Share URL Copied" : "Copy Share URL"}</span>
                </button>
                <button
                  onClick={handleCopyJson}
                  className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2a2a3b] hover:border-cyan-500/60"
                >
                  {copiedJson ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedJson ? "Copied" : "Copy JSON"}</span>
                </button>
                <button
                  onClick={handleDownloadJson}
                  className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2a2a3b] hover:border-cyan-500/60"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="max-h-36 overflow-auto rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {jsonString}
            </pre>
          </div>

          {/* Import */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Import Scene JSON
              </span>
              <label className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2a2a3b] cursor-pointer hover:border-cyan-500/60">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .json</span>
                <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={4}
              placeholder="Paste exported Sci Sandbox JSON here..."
              className="w-full rounded border border-slate-200 dark:border-[#2a2a3b] bg-slate-50 dark:bg-[#121212] p-2.5 font-mono text-[11px] outline-none focus:border-cyan-500"
            />
            {errorMsg && <p className="text-rose-500 text-xs">{errorMsg}</p>}
            <div className="flex justify-end">
              <button
                onClick={handleImport}
                disabled={!importText.trim()}
                className="px-3.5 py-1.5 rounded bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:opacity-40"
              >
                Load Scene JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
