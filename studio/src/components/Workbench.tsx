import { ChatPanel } from "./ChatPanel";
import { PreviewPanel } from "./PreviewPanel";
import type { useStudioStore } from "../store";

interface WorkbenchProps {
  store: ReturnType<typeof useStudioStore>;
}

export function Workbench({ store }: WorkbenchProps) {
  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold text-white">Studio</span>
          <span className="rounded-full bg-indigo-600/20 px-2 py-0.5 text-xs text-indigo-400">
            MVP
          </span>
        </div>
        <button
          onClick={store.resetSetup}
          className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
        >
          Change API Key
        </button>
      </header>

      {/* Main layout */}
      <div className="flex min-h-0 flex-1">
        <ChatPanel
          messages={store.messages}
          model={store.model}
          isSending={store.isSending}
          onSendMessage={store.sendMessage}
          onModelChange={store.setModel}
        />
        <PreviewPanel
          device={store.device}
          expoUrl={store.expoUrl}
          onDeviceChange={store.setDevice}
          onExpoUrlChange={store.setExpoUrl}
        />
      </div>
    </div>
  );
}
