import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

type BrandLogoProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  markOnly?: boolean;
  tone?: "default" | "light";
  decorative?: boolean;
};

/**
 * LaunchPad's lift mark pairs a grounded L-shaped platform with a rising idea.
 * Keeping the logo inline lets the wordmark use the app's self-hosted Fredoka
 * face and gives dark surfaces a purpose-built light treatment.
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
      viewBox={markOnly ? "0 0 64 64" : "0 0 336 64"}
      xmlns="http://www.w3.org/2000/svg"
      className={cn("block shrink-0", className)}
      {...labelProps}
      {...props}
    >
      <rect x="4" y="4" width="56" height="56" rx="18" fill={light ? "#FFFFFF" : "#2F3045"} />
      <path
        d="M18 17v21c0 5 3 8 8 8h21"
        fill="none"
        stroke={light ? "#2F3045" : "#FFFFFF"}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27 36c1-8 6-14 14-18"
        fill="none"
        stroke="#5AC8DB"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="42" cy="17" r="7" fill="#F46C3E" />
      {!markOnly && (
        <text
          x="76"
          y="45"
          fill={light ? "#FFFFFF" : "#2B2B2B"}
          fontFamily="Fredoka Variable, Fredoka, Arial Rounded MT Bold, sans-serif"
          fontSize="43"
          fontWeight="650"
          letterSpacing="-1.25"
        >
          Launch<tspan fill={light ? "#B8EDF3" : "#C6440F"}>Pad</tspan>
        </text>
      )}
    </svg>
  );
}
