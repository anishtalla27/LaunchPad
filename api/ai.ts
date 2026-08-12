import type { IncomingHttpHeaders } from "node:http";
import { createClient } from "@supabase/supabase-js";

export interface ApiRequest {
  method?: string;
  headers: IncomingHttpHeaders;
  body?: unknown;
}

export interface ApiResponse {
  status: (statusCode: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "32kb",
    },
  },
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-3.1-flash-lite";
const MAX_TOKENS_CAP = 3000;
const DEFAULT_MAX_TOKENS = 600;
const TIMEOUT_MS = 20_000;

interface Message {
  role: string;
  content?: unknown;
  tool_calls?: unknown[];
  tool_call_id?: string;
  name?: string;
}

function sendError(res: ApiResponse, status: number, code: string, details?: Record<string, unknown>) {
  res.status(status).json({ error: { code, ...details } });
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return sendError(res, 405, "METHOD_NOT_ALLOWED");
  }
  if (process.env.CHILD_DATA_MODE !== "verified-parental-consent") {
    return sendError(res, 403, "EXTERNAL_AI_DISABLED");
  }

  const authorization = req.headers.authorization;
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!accessToken) return sendError(res, 401, "AUTH_FAILED");
  if (!supabaseUrl || !supabaseKey) return sendError(res, 503, "SERVICE_UNAVAILABLE");

  const authClient = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(accessToken);
  if (userError || !userData.user) return sendError(res, 401, "AUTH_FAILED");

  const body = req.body as Record<string, unknown>;
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return sendError(res, 400, "INVALID_REQUEST");
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return sendError(res, 500, "MISSING_API_KEY");
  }

  const { data: quotaData, error: quotaError } = await authClient.rpc("consume_ai_rate_limit");
  if (quotaError || !quotaData || typeof quotaData !== "object") {
    return sendError(res, 503, "SERVICE_UNAVAILABLE");
  }
  const quota = quotaData as { allowed?: boolean; limit?: number; remaining?: number; reset_at?: string; window?: string };
  if (!quota.allowed) {
    const resetMs = quota.reset_at ? new Date(quota.reset_at).getTime() : Date.now() + 60_000;
    const retryAfter = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
    res.setHeader("Retry-After", String(retryAfter));
    res.setHeader("X-RateLimit-Limit", String(quota.limit ?? 20));
    res.setHeader("X-RateLimit-Remaining", "0");
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(resetMs / 1000)));
    return sendError(res, 429, "RATE_LIMITED", { retryAfter, resetAt: quota.reset_at, window: quota.window });
  }
  res.setHeader("X-RateLimit-Limit", String(quota.limit ?? 20));
  res.setHeader("X-RateLimit-Remaining", String(quota.remaining ?? 0));

  const messages = body.messages as Message[];
  // The server owns the model choice so callers cannot use this proxy to select
  // an unexpectedly expensive OpenRouter model.
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
  const temperature = typeof body.temperature === "number" && Number.isFinite(body.temperature)
    ? Math.min(2, Math.max(0, body.temperature))
    : undefined;
  const seed = typeof body.seed === "number" && Number.isSafeInteger(body.seed)
    ? body.seed
    : undefined;
  const maxTokens = typeof body.max_tokens === "number" && Number.isFinite(body.max_tokens) && body.max_tokens > 0
    ? Math.min(Math.floor(body.max_tokens), MAX_TOKENS_CAP)
    : DEFAULT_MAX_TOKENS;
  const tools = Array.isArray(body.tools) ? body.tools : undefined;
  const toolChoice = body.tool_choice != null ? body.tool_choice : undefined;
  const responseFormat = body.response_format != null ? body.response_format : undefined;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        ...(temperature !== undefined ? { temperature } : {}),
        ...(seed !== undefined ? { seed } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
        messages,
        ...(tools ? { tools } : {}),
        ...(toolChoice !== undefined ? { tool_choice: toolChoice } : {}),
        ...(tools ? { parallel_tool_calls: false } : {}),
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      return sendError(res, 504, "REQUEST_TIMEOUT");
    }
    return sendError(res, 502, "NETWORK_ERROR");
  }
  clearTimeout(timeoutId);

  if (!upstreamRes.ok) {
    const code = upstreamErrorCode(upstreamRes.status);
    return sendError(res, upstreamRes.status >= 500 ? 502 : upstreamRes.status, code);
  }

  let data: { choices?: Array<{ message?: unknown }> };
  try {
    data = (await upstreamRes.json()) as typeof data;
  } catch {
    return sendError(res, 502, "NO_RESPONSE");
  }

  const message = data.choices?.[0]?.message;
  if (!message) return sendError(res, 502, "NO_RESPONSE");

  return res.status(200).json({ message });
}

function upstreamErrorCode(status: number): string {
  if (status === 401 || status === 403) return "AUTH_FAILED";
  if (status === 404) return "MODEL_UNAVAILABLE";
  if (status === 429) return "RATE_LIMITED";
  return "SERVICE_UNAVAILABLE";
}
