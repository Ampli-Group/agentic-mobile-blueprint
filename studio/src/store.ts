import { useState, useCallback } from "react";
import type { ChatMessage, CursorModel, DevicePreset } from "./types";
import { IPHONE_PRESETS } from "./types";

const API_KEY_STORAGE_KEY = "studio:cursor-api-key";
const EXPO_URL_STORAGE_KEY = "studio:expo-url";

function loadApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function loadExpoUrl(): string {
  try {
    return localStorage.getItem(EXPO_URL_STORAGE_KEY) ?? "http://localhost:8081";
  } catch {
    return "http://localhost:8081";
  }
}

export function useStudioStore() {
  const [apiKey, setApiKeyState] = useState(loadApiKey);
  const [isSetup, setIsSetup] = useState(() => loadApiKey().length > 0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [model, setModel] = useState<CursorModel>("claude-sonnet-4-20250514");
  const [device, setDevice] = useState<DevicePreset>(IPHONE_PRESETS[2]!);
  const [expoUrl, setExpoUrlState] = useState(loadExpoUrl);
  const [isSending, setIsSending] = useState(false);

  const setApiKey = useCallback((key: string) => {
    localStorage.setItem(API_KEY_STORAGE_KEY, key);
    setApiKeyState(key);
  }, []);

  const completeSetup = useCallback(
    (key: string) => {
      setApiKey(key);
      setIsSetup(true);
    },
    [setApiKey],
  );

  const setExpoUrl = useCallback((url: string) => {
    localStorage.setItem(EXPO_URL_STORAGE_KEY, url);
    setExpoUrlState(url);
  }, []);

  const resetSetup = useCallback(() => {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
    setApiKeyState("");
    setIsSetup(false);
  }, []);

  const sendMessage = useCallback(
    async (content: string) => {
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsSending(true);

      try {
        const response = await callCursorAgent(apiKey, model, content);
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: response,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errorMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Unknown error"}`,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsSending(false);
      }
    },
    [apiKey, model],
  );

  return {
    apiKey,
    isSetup,
    messages,
    model,
    device,
    expoUrl,
    isSending,
    setModel,
    setDevice,
    setExpoUrl,
    completeSetup,
    resetSetup,
    sendMessage,
  };
}

/**
 * Stub for Cursor Cloud Agents API. This is a pluggable transport —
 * replace the body when the real API shape is finalized.
 */
async function callCursorAgent(
  _apiKey: string,
  _model: CursorModel,
  userMessage: string,
): Promise<string> {
  // MVP stub: simulate a response. Replace with real Cursor API call.
  await new Promise((r) => setTimeout(r, 800 + Math.random() * 700));
  return (
    `[Studio MVP — agent integration pending]\n\n` +
    `Received: "${userMessage}"\n\n` +
    `This is a placeholder response. When the Cursor Cloud Agents API ` +
    `integration is complete, the agent will modify your mobile app code ` +
    `and you'll see live changes in the preview panel.`
  );
}
