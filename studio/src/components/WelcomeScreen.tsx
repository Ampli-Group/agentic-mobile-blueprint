import { useState, type FormEvent } from "react";

interface WelcomeScreenProps {
  onComplete: (apiKey: string) => void;
}

export function WelcomeScreen({ onComplete }: WelcomeScreenProps) {
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = key.trim();
    if (trimmed.length > 0) {
      onComplete(trimmed);
    }
  }

  return (
    <div className="flex h-full items-center justify-center p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600/20 text-3xl">
            🚀
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Welcome to Studio
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Prototype your mobile app with AI. Enter your Cursor API key to get
            started.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="api-key"
              className="mb-1.5 block text-sm font-medium text-zinc-300"
            >
              Cursor API Key
            </label>
            <div className="relative">
              <input
                id="api-key"
                type={showKey ? "text" : "password"}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="sk-..."
                autoFocus
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 pr-20 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
              >
                {showKey ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={key.trim().length === 0}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue
          </button>
        </form>

        <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-xs text-zinc-500">
          <p className="mb-1 font-medium text-zinc-400">
            🔒 Local-only storage
          </p>
          <p>
            Your API key is stored in your browser's localStorage and is never
            sent to any server other than the Cursor API. This is intended for
            local development only.
          </p>
        </div>
      </div>
    </div>
  );
}
