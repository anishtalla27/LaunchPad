import type { IncomingHttpHeaders } from "node:http";
import { createClient } from "@supabase/supabase-js";

export interface ContactApiRequest {
  method?: string;
  headers: IncomingHttpHeaders;
  body?: unknown;
}

export interface ContactApiResponse {
  status: (statusCode: number) => ContactApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "16kb",
    },
  },
};

const CATEGORIES = new Set(["Question", "Issue", "Feedback", "Other"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sendError(res: ContactApiResponse, status: number, code: string) {
  return res.status(status).json({ error: { code } });
}

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return null;
  return trimmed;
}

function pageUrlFrom(req: ContactApiRequest, submittedUrl: unknown): string {
  const candidate = typeof submittedUrl === "string" ? submittedUrl : "";
  try {
    const parsed = new URL(candidate);
    const allowedHost = parsed.hostname === "launchpad143.com" || parsed.hostname === "www.launchpad143.com" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (allowedHost && parsed.pathname === "/terms") return `${parsed.origin}${parsed.pathname}`;
  } catch {
    // Fall through to the canonical page URL.
  }
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  return host === "launchpad143.com" ? "https://launchpad143.com/terms" : "https://www.launchpad143.com/terms";
}

export default async function handler(req: ContactApiRequest, res: ContactApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Allow", "POST");
  if (req.method !== "POST") return sendError(res, 405, "METHOD_NOT_ALLOWED");
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return sendError(res, 400, "INVALID_REQUEST");
  }

  const body = req.body as Record<string, unknown>;
  const website = text(body.website, 200);
  if (website) return res.status(200).json({ ok: true });

  const name = text(body.name, 80);
  const email = text(body.email, 254);
  const categoryInput = text(body.category, 20);
  const subject = text(body.subject, 120);
  const message = text(body.message, 2000);
  if (!name || !message || email === null || categoryInput === null || subject === null) {
    return sendError(res, 400, "INVALID_REQUEST");
  }
  if (email && !EMAIL_PATTERN.test(email)) return sendError(res, 400, "INVALID_EMAIL");
  if (categoryInput && !CATEGORIES.has(categoryInput)) return sendError(res, 400, "INVALID_CATEGORY");

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) return sendError(res, 503, "SERVICE_UNAVAILABLE");

  try {
    const client = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.from("support_submissions").insert({
      name,
      email: email || null,
      category: categoryInput || "Other",
      subject: subject || null,
      message,
      page_url: pageUrlFrom(req, body.pageUrl),
      status: "new",
    });
    if (error) return sendError(res, 502, "DATABASE_ERROR");
    return res.status(201).json({ ok: true });
  } catch {
    return sendError(res, 502, "NETWORK_ERROR");
  }
}
