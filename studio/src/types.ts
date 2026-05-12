export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

export interface DevicePreset {
  name: string;
  width: number;
  height: number;
}

export const IPHONE_PRESETS: DevicePreset[] = [
  { name: "iPhone SE", width: 375, height: 667 },
  { name: "iPhone 14", width: 390, height: 844 },
  { name: "iPhone 15", width: 393, height: 852 },
  { name: "iPhone 15 Pro", width: 393, height: 852 },
  { name: "iPhone 15 Pro Max", width: 430, height: 932 },
  { name: "iPhone 16", width: 393, height: 852 },
  { name: "iPhone 16 Pro Max", width: 440, height: 956 },
];

export const CURSOR_MODELS = [
  "claude-sonnet-4-20250514",
  "claude-3.5-sonnet",
  "gpt-4o",
  "gpt-4o-mini",
  "gemini-2.5-pro",
  "cursor-small",
] as const;

export type CursorModel = (typeof CURSOR_MODELS)[number];
