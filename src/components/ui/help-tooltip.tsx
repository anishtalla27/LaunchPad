import { useId, useState } from "react";

const DEFINITIONS: Record<string, string> = {
  "Profit per unit": "How much money you make on each sale after paying all your costs.",
  "Cost per unit": "About how much it costs to make or deliver one item or session.",
  "Fixed costs": "Costs you pay even if you do not sell anything this month.",
  "Variable costs": "Costs that happen each time you make a product or run a session.",
  "Pricing": "Choosing what customers pay, then checking whether that price covers costs and leaves profit.",
  "Price test": "A pretend scenario where you change price and sales to see what might happen.",
  "Monthly revenue": "All the money you earn from sales in one month.",
  "Monthly costs": "Everything you spend in a month: fixed costs plus what it costs to make products.",
  "Monthly profit": "The money left over after paying all costs. This is what you keep!",
  "Profit margin": "What percent of each sale price turns into profit. Higher is better!",
  "Break-even point": "How many products you need to sell each month to cover all your costs.",
  "Customer satisfaction": "How happy your customers are. Happy customers come back and bring friends!",
  "Inventory": "Items you made but haven't sold yet. Too many can mean you're making more than customers want.",
  "Demand": "How many customers actually want to buy your product this week.",
};

export function HelpTooltip({ term }: { term: string }) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const definition = DEFINITIONS[term];
  if (!definition) return null;

  return (
    <span className="relative ml-1 inline-flex items-center align-middle">
      <button
        type="button"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            event.currentTarget.blur();
          }
        }}
        className="group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white transition-colors hover:bg-aqua focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2"
        aria-label={`What is ${term}?`}
        aria-describedby={tooltipId}
      >
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-sky-deep transition-colors group-hover:bg-coral-dark">?</span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        hidden={!open}
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-52 -translate-x-1/2 whitespace-normal rounded-xl border-2 border-sky-soft bg-white px-3 py-2 text-[11px] font-medium leading-relaxed text-ink shadow-card"
      >
        <strong className="font-bold text-sky-deep">{term}: </strong>
        {definition}
      </span>
    </span>
  );
}
