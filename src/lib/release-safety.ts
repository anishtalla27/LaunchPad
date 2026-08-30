export type ChildDataMode = "local-only" | "verified-parental-consent" | "development";

const configuredMode = import.meta.env.VITE_CHILD_DATA_MODE?.trim();

export function resolveChildDataMode(configured: string | undefined, development: boolean): ChildDataMode {
  if (configured === "verified-parental-consent") return "verified-parental-consent";
  if (configured === "local-only") return "local-only";
  return development ? "development" : "local-only";
}

// A production build must opt in explicitly after the operator's parental-
// consent process has been reviewed. Development remains cloud-capable so the
// authenticated flows can be tested without weakening the published default.
export const CHILD_DATA_MODE = resolveChildDataMode(configuredMode, import.meta.env.DEV);

export const CLOUD_ACCOUNTS_ALLOWED = CHILD_DATA_MODE !== "local-only";
export const EXTERNAL_AI_ALLOWED = CHILD_DATA_MODE !== "local-only";
