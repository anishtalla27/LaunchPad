import { useEffect, useState } from "react";
import { Pencil, CheckCircle2 } from "lucide-react";
import { injectFieldCardStyles } from "@/components/ui/field-card";
import {
  IMPROVEMENT_FIELDS,
  fieldDef,
  isValidIntakeValue,
  type ImprovementFieldKey,
  type ImprovementIntakeValues,
} from "@/lib/improvement-intake";

interface ImprovementWizardProps {
  initialValues: ImprovementIntakeValues;
  onChange: (values: ImprovementIntakeValues) => void;
  onComplete: (values: ImprovementIntakeValues) => void;
}

function initialCommittedKeys(values: ImprovementIntakeValues): Set<ImprovementFieldKey> {
  return new Set(IMPROVEMENT_FIELDS.filter((f) => isValidIntakeValue(f.key, values[f.key])).map((f) => f.key));
}

// Deterministic, form-driven replacement for the old AI-gated chat interview.
// Every field is validated locally (see src/lib/improvement-intake.ts), and
// progression is tracked explicitly via `committedKeys` — a field is "done"
// once the user has committed it (via Continue, or the force-accept
// fallback), never re-derived by re-validating its stored text. That
// distinction matters: the fallback exists precisely for answers that fail
// validation, so completion can't depend on them passing it retroactively.
// The AI is not involved in deciding whether an answer is "done" at all, so
// a child's own wording is always recognized and no question is ever
// repeated once its field has been committed.
export function ImprovementWizard({ initialValues, onChange, onComplete }: ImprovementWizardProps) {
  const [values, setValues] = useState<ImprovementIntakeValues>(initialValues);
  const [committedKeys, setCommittedKeys] = useState<Set<ImprovementFieldKey>>(() => initialCommittedKeys(initialValues));
  const [manualFocusKey, setManualFocusKey] = useState<ImprovementFieldKey | null>(null);
  const [justSaved, setJustSaved] = useState<ImprovementFieldKey | null>(null);

  useEffect(() => {
    injectFieldCardStyles();
  }, []);

  const firstUncommitted = IMPROVEMENT_FIELDS.find((f) => !committedKeys.has(f.key))?.key ?? null;
  const activeKey = manualFocusKey ?? firstUncommitted ?? IMPROVEMENT_FIELDS[IMPROVEMENT_FIELDS.length - 1].key;
  const activeField = fieldDef(activeKey);
  const draftValue = values[activeKey];
  const isValid = isValidIntakeValue(activeKey, draftValue);
  const hasAnyText = draftValue.trim() !== "";

  const commit = (key: ImprovementFieldKey, rawValue: string) => {
    const next: ImprovementIntakeValues = { ...values, [key]: rawValue };
    setValues(next);
    onChange(next);
    setManualFocusKey(null);
    setJustSaved(key);
    window.setTimeout(() => setJustSaved((current) => (current === key ? null : current)), 1200);

    setCommittedKeys((prev) => {
      const nextCommitted = new Set(prev);
      nextCommitted.add(key);
      if (nextCommitted.size === IMPROVEMENT_FIELDS.length) {
        onComplete(next);
      }
      return nextCommitted;
    });
  };

  const setDraft = (rawValue: string) => {
    const next: ImprovementIntakeValues = { ...values, [activeKey]: rawValue };
    setValues(next);
    onChange(next);
  };

  const answeredFields = IMPROVEMENT_FIELDS.filter((f) => f.key !== activeKey && committedKeys.has(f.key));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="rounded-3xl border border-[#D8E2E5] bg-white px-5 py-5 shadow-[0_10px_24px_rgba(31,44,50,0.08)]">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#0E92A3]">
          Question {IMPROVEMENT_FIELDS.findIndex((f) => f.key === activeKey) + 1} of {IMPROVEMENT_FIELDS.length}
        </p>
        <h2 className="mt-1 text-xl font-extrabold leading-snug text-[#2B2B2B]">{activeField.question}</h2>
        {activeField.helper && <p className="mt-1 text-sm text-[#5C7F87]">{activeField.helper}</p>}

        <div className="mt-4">
          {activeField.type === "money" ? (
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 select-none font-semibold text-[#5C7F87]">
                $
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={draftValue}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={activeField.placeholder}
                className="bauhaus-field-input"
                style={{ paddingLeft: "1.75rem" }}
                aria-label={activeField.label}
              />
            </div>
          ) : (
            <textarea
              value={draftValue}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={activeField.placeholder}
              rows={3}
              className="bauhaus-field-input"
              aria-label={activeField.label}
            />
          )}
        </div>

        {!isValid && hasAnyText && (
          <p className="mt-2 text-xs font-semibold text-[#9A5A12]">
            That looks a little short — add a bit more detail, or use the button below if this is really your answer.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isValid}
            onClick={() => commit(activeKey, draftValue)}
            className="rounded-xl bg-[#0E92A3] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#E1603F] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue
          </button>
          {!isValid && hasAnyText && (
            <button
              type="button"
              onClick={() => commit(activeKey, draftValue)}
              className="text-sm font-bold text-[#0E92A3] underline decoration-dotted underline-offset-4 hover:text-[#E1603F]"
            >
              This is my answer — continue anyway
            </button>
          )}
          {justSaved === activeKey && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#28A66A]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Saved
            </span>
          )}
        </div>
      </div>

      <div className="rounded-3xl border border-[#D0EAF0] bg-[#F8FBFC] px-5 py-5">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#4F747C]">Your answers so far</p>
        {answeredFields.length === 0 ? (
          <p className="mt-2 text-sm text-[#71939B]">Nothing yet — your answers will show up here as you go.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {answeredFields.map((f) => (
              <li key={f.key} className="rounded-2xl border border-[#D0EAF0] bg-white px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#71939B]">{f.label}</p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#2B2B2B]">
                      {f.type === "money" ? `$${(Number(values[f.key]) || 0).toFixed(2)}` : values[f.key]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualFocusKey(f.key)}
                    aria-label={`Edit ${f.label}`}
                    className="flex-shrink-0 rounded-lg p-1.5 text-[#0E92A3] hover:bg-[#EAF7FB]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
