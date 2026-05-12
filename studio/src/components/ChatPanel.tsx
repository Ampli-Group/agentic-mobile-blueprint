import { useState, useRef, useEffect, type FormEvent, type KeyboardEvent } from "react";
import { CURSOR_MODELS, type ChatMessage, type CursorModel } from "../types";

interface ChatPanelProps {
  messages: ChatMessage[];
  model: CursorModel;
  isSending: boolean;
  onSendMessage: (content: string) => void;
  onModelChange: (model: CursorModel) => void;
}

export function ChatPanel({
  messages,
  model,
  isSending,
  onSendMessage,
  onModelChange,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height =
        Math.min(textareaRef.current.scrollHeight, 160) + "px";
    }
  }, [input]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (trimmed.length === 0 || isSending) return;
    setInput("");
    onSendMessage(trimmed);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <div className="flex w-[420px] min-w-[320px] flex-col border-r border-zinc-800">
      {/* Model selector */}
      <div className="border-b border-zinc-800 px-4 py-2">
        <label className="mb-1 block text-xs text-zinc-500">Model</label>
        <select
          value={model}
          onChange={(e) => onModelChange(e.target.value as CursorModel)}
          className="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 outline-none focus:border-indigo-500"
        >
          {CURSOR_MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-center text-sm text-zinc-600">
            <div>
              <p className="mb-1 text-base">💬</p>
              <p>Describe the changes you want to make to your mobile app.</p>
              <p className="mt-1 text-xs text-zinc-700">
                The agent will modify code in <code>mobile/</code> and you'll
                see live updates in the preview.
              </p>
            </div>
          </div>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`mb-3 ${msg.role === "user" ? "text-right" : "text-left"}`}
          >
            <div
              className={`inline-block max-w-[90%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                msg.role === "user"
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-800 text-zinc-200"
              }`}
            >
              {msg.content}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-600">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
        {isSending && (
          <div className="mb-3 text-left">
            <div className="inline-block rounded-xl bg-zinc-800 px-3 py-2 text-sm text-zinc-400">
              <span className="animate-pulse">Thinking…</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-zinc-800 p-3"
      >
        <div className="flex gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe a change…"
            rows={1}
            className="flex-1 resize-none rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={input.trim().length === 0 || isSending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
