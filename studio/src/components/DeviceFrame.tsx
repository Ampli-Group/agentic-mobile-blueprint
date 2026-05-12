import { useState } from "react";
import type { DevicePreset } from "../types";

interface DeviceFrameProps {
  device: DevicePreset;
  expoUrl: string;
}

const SCALE_FACTOR = 0.75;
const BEZEL = 16;
const NOTCH_HEIGHT = 44;
const HOME_BAR_HEIGHT = 34;
const CORNER_RADIUS = 44;

export function DeviceFrame({ device, expoUrl }: DeviceFrameProps) {
  const [iframeError, setIframeError] = useState(false);

  const scaledWidth = device.width * SCALE_FACTOR;
  const scaledHeight = device.height * SCALE_FACTOR;

  const frameWidth = scaledWidth + BEZEL * 2;
  const frameHeight = scaledHeight + BEZEL * 2;

  return (
    <div
      className="relative flex-shrink-0"
      style={{ width: frameWidth, height: frameHeight }}
    >
      {/* Device shell */}
      <div
        className="absolute inset-0 rounded-[var(--radius)] border-[3px] border-zinc-700 bg-zinc-950 shadow-2xl"
        style={{ "--radius": `${CORNER_RADIUS}px` } as React.CSSProperties}
      />

      {/* Notch / Dynamic Island */}
      <div className="absolute left-1/2 top-2 z-10 -translate-x-1/2">
        <div className="h-[26px] w-[120px] rounded-full bg-zinc-950" />
      </div>

      {/* Screen area */}
      <div
        className="absolute overflow-hidden bg-white"
        style={{
          top: BEZEL,
          left: BEZEL,
          width: scaledWidth,
          height: scaledHeight,
          borderRadius: CORNER_RADIUS - BEZEL / 2,
        }}
      >
        {/* Status bar overlay */}
        <div
          className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-6"
          style={{ height: NOTCH_HEIGHT * SCALE_FACTOR }}
        >
          <span className="text-[10px] font-semibold text-black">9:41</span>
          <div className="flex items-center gap-1">
            <div className="h-[6px] w-[14px] rounded-full bg-black/60" />
            <div className="h-[6px] w-[6px] rounded-full bg-black/60" />
            <div className="relative h-[7px] w-[16px] rounded-sm border border-black/50">
              <div className="absolute inset-[1px] right-[3px] rounded-sm bg-black/70" />
            </div>
          </div>
        </div>

        {/* iframe */}
        {iframeError ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-zinc-900 p-4 text-center">
            <div className="text-2xl">📱</div>
            <p className="text-xs text-zinc-400">
              Could not load Expo Web preview.
            </p>
            <p className="text-xs text-zinc-500">
              Make sure Expo Web is running at:
            </p>
            <code className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-300">
              {expoUrl}
            </code>
            <p className="mt-2 text-xs text-zinc-600">
              Run:{" "}
              <code className="text-zinc-400">
                mise run mobile
              </code>{" "}
              then press <code className="text-zinc-400">w</code> for web
            </p>
            <button
              onClick={() => setIframeError(false)}
              className="mt-2 rounded bg-indigo-600 px-3 py-1 text-xs text-white hover:bg-indigo-500"
            >
              Retry
            </button>
          </div>
        ) : (
          <iframe
            src={expoUrl}
            onError={() => setIframeError(true)}
            title="Expo Web Preview"
            className="h-full w-full border-0"
            style={{ transform: "scale(1)", transformOrigin: "top left" }}
          />
        )}

        {/* Home indicator */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center"
          style={{ height: HOME_BAR_HEIGHT * SCALE_FACTOR }}
        >
          <div className="h-[4px] w-[100px] rounded-full bg-black/30" />
        </div>
      </div>
    </div>
  );
}
