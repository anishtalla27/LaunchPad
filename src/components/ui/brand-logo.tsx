import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

type BrandLogoProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  markOnly?: boolean;
  tone?: "default" | "light";
  decorative?: boolean;
};

/**
 * LaunchPad's lift mark turns a stable platform into a clear path upward.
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
      viewBox={markOnly ? "0 0 68 64" : "0 0 360 64"}
      xmlns="http://www.w3.org/2000/svg"
      className={cn("block shrink-0", className)}
      {...labelProps}
      {...props}
    >
      <ellipse cx="34" cy="39" rx="32" ry="18" fill="#5AC8DB" />
      <ellipse cx="34" cy="38" rx="19" ry="9.5" fill="#FFFFFF" />
      <path d="M30 14h8l9 48H21z" fill="#FFFFFF" />
      <circle cx="34" cy="13" r="9" fill="#F46C3E" stroke="#FFFFFF" strokeWidth="2.5" />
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
