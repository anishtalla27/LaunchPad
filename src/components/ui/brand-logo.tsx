import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

type BrandLogoProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  markOnly?: boolean;
  tone?: "default" | "light";
  decorative?: boolean;
};

/**
 * LaunchPad's lift mark turns a stable platform into a clear path upward.
 * The teal app tile keeps the mark distinct on every surface and matches the
 * public favicon and approved compact brand treatment.
 * Keeping the logo inline lets the wordmark use the app's self-hosted Fredoka
 * face and keeps the primary teal, orange, and white identity consistent.
 */
export function BrandLogo({
  className,
  markOnly = false,
  tone = "default",
  decorative = false,
  ...props
}: BrandLogoProps) {
  const light = tone === "light";
  const labelProps = decorative
    ? { "aria-hidden": true as const }
    : { "aria-label": markOnly ? "LaunchPad mark" : "LaunchPad", role: "img" as const };

  return (
    <svg
      viewBox={markOnly ? "0 0 64 64" : "0 0 360 64"}
      xmlns="http://www.w3.org/2000/svg"
      className={cn("block shrink-0", className)}
      {...labelProps}
      {...props}
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#5AC8DB" />
      <ellipse cx="32" cy="38" rx="23" ry="13" fill="#FFFFFF" />
      <ellipse cx="32" cy="37" rx="14" ry="7" fill="#5AC8DB" />
      <path d="M29 14h6l8 42H21z" fill="#FFFFFF" />
      <circle cx="32" cy="14" r="8" fill="#F46C3E" stroke="#FFFFFF" strokeWidth="2.5" />
      {!markOnly && (
        <text
          x="80"
          y="46"
          fill={light ? "#FFFFFF" : "#5AC8DB"}
          fontFamily="Fredoka Variable, Fredoka, Arial Rounded MT Bold, sans-serif"
          fontSize="44"
          fontWeight="650"
          letterSpacing="-1.4"
        >
          Launch<tspan fill="#F46C3E">Pad</tspan>
        </text>
      )}
    </svg>
  );
}
