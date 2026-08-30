import { askOpenRouterText } from "@/lib/openrouter-ai";
import { EXTERNAL_AI_ALLOWED } from "@/lib/release-safety";

export type AIProvider = "openrouter" | "template";
export const AI_PROVIDER: AIProvider =
  EXTERNAL_AI_ALLOWED && import.meta.env.VITE_AI_PROVIDER !== "template" ? "openrouter" : "template";

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIProgress {
  progress: number;
  text: string;
}

export interface GenerateAIOptions {
  messages: AIMessage[];
  template: () => string;
  maxTokens?: number;
  temperature?: number;
  seed?: number;
  jsonMode?: boolean;
  onProgress?: (progress: AIProgress) => void;
  signal?: AbortSignal;
}

export interface GenerateAIResult {
  text: string;
  provider: AIProvider;
}

export async function generateAI(options: GenerateAIOptions): Promise<GenerateAIResult> {
  if (AI_PROVIDER === "template") {
    return { text: options.template(), provider: "template" };
  }

  try {
    const text = await askOpenRouterText({
      messages: options.messages,
      maxTokens: options.maxTokens,
      temperature: options.temperature,
      seed: options.seed,
      jsonMode: options.jsonMode,
      signal: options.signal,
    });
    return { text, provider: "openrouter" };
  } catch {
    // The template is a complete, grounded response—not a placeholder. Any
    // upstream failure should degrade to it. Do not depend on `instanceof`
    // here: errors crossing a hot-reload or bundle boundary can have the right
    // code but a different class identity.
    return { text: options.template(), provider: "template" };
  }
}
