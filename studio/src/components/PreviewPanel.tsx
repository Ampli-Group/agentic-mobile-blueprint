import { useState } from "react";
import { IPHONE_PRESETS, type DevicePreset } from "../types";
import { DeviceFrame } from "./DeviceFrame";

interface PreviewPanelProps {
  device: DevicePreset;
  expoUrl: string;
  onDeviceChange: (device: DevicePreset) => void;
  onExpoUrlChange: (url: string) => void;
}

export function PreviewPanel({
  device,
  expoUrl,
  onDeviceChange,
  onExpoUrlChange,
}: PreviewPanelProps) {
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(expoUrl);

  function commitUrl() {
    onExpoUrlChange(urlDraft.trim() || "http://localhost:8081");
    setEditingUrl(false);
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-zinc-900">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-zinc-800 px-4 py-2">
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-zinc-500">Device:</label>
          <select
            value={device.name}
            onChange={(e) => {
              const found = IPHONE_PRESETS.find(
                (d) => d.name === e.target.value,
              );
              if (found) onDeviceChange(found);
            }}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-300 outline-none focus:border-indigo-500"
          >
            {IPHONE_PRESETS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name} ({d.width}×{d.height})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs text-zinc-500">Expo URL:</label>
          {editingUrl ? (
            <input
              autoFocus
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onBlur={commitUrl}
              onKeyDown={(e) => e.key === "Enter" && commitUrl()}
              className="w-52 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-300 outline-none focus:border-indigo-500"
            />
          ) : (
            <button
              onClick={() => {
                setUrlDraft(expoUrl);
                setEditingUrl(true);
              }}
              className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
            >
              {expoUrl}
            </button>
          )}
        </div>

        <div className="ml-auto text-xs text-zinc-600">
          {device.width}×{device.height}pt
        </div>
      </div>

      {/* Preview area */}
      <div className="flex flex-1 items-center justify-center overflow-auto p-6">
        <DeviceFrame device={device} expoUrl={expoUrl} />
      </div>
    </div>
  );
}
