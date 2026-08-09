import React from "react";

const STEPS = [
  { number: 1, label: "Product Info" },
  { number: 2, label: "Fixed Costs" },
  { number: 3, label: "Variable Costs" },
  { number: 4, label: "Pricing" },
  { number: 5, label: "Results" },
];

export function ProgressSteps({ currentStep, mode = "create" }: { currentStep: number; mode?: "create" | "improve" }) {
  const steps = mode === "improve"
    ? STEPS.map((step) => step.number === 1 ? { ...step, label: "Current Product" } : step.number === 5 ? { ...step, label: "Improvement Plan" } : step)
    : STEPS;
  return (
    <div
      className="flex items-center justify-center gap-1 sm:gap-2 mb-8"
      role="list"
      aria-label={`Step ${currentStep} of ${steps.length}`}
    >
      {steps.map((step, index) => {
        const isActive = step.number === currentStep;
        const isDone = step.number < currentStep;
        return (
          <React.Fragment key={step.number}>
            <div className="flex flex-col items-center gap-1" role="listitem" aria-current={isActive ? "step" : undefined}>
              <div
                aria-hidden="true"
                className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-xs font-bold transition-all duration-300 ${
                  isActive
                    ? "bg-coral-dark text-white shadow-coral scale-110"
                    : isDone
                    ? "bg-sky-deep text-white"
                    : "bg-aqua text-muted"
                }`}
              >
                {isDone ? "✓" : step.number}
              </div>
              <span
                className={`text-[9px] sm:text-[10px] font-bold hidden sm:block max-w-[56px] text-center leading-tight ${
                  isActive ? "text-coral-dark" : isDone ? "text-sky-deep" : "text-muted"
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < steps.length - 1 && (
              <div
                aria-hidden="true"
                className={`h-1 flex-1 max-w-[32px] sm:max-w-[48px] rounded-full transition-all mb-4 ${
                  isDone ? "bg-sky-deep" : "bg-aqua"
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
