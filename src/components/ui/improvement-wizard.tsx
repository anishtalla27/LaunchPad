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
  const canForceTextAnswer = activeField.type === "text" && !isValid && hasAnyText;

  const commit = (key: ImprovementFieldKey, rawValue: string) => {
    const next: ImprovementIntakeValues = { ...values, [key]: rawValue };
    setValues(next);
    onChange(next);
    setManualFocusKey(null);
    setJustSaved(key);
    window.setTimeout(() => setJustSaved((current) => (current === key ? null : current)), 1200);

    const nextCommitted = new Set(committedKeys);
    nextCommitted.add(key);
    setCommittedKeys(nextCommitted);
    if (nextCommitted.size === IMPROVEMENT_FIELDS.length) {
      onComplete(next);
    }
  };

  const setDraft = (rawValue: string) => {
    const next: ImprovementIntakeValues = { ...values, [activeKey]: rawValue };
    setValues(next);
    onChange(next);
  };

  const answeredFields = IMPROVEMENT_FIELDS.filter((f) => f.key !== activeKey && committedKeys.has(f.key));

  return (
    <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="rounded-3xl border border-sky-soft bg-white px-5 py-5 shadow-[0_10px_24px_rgba(31,44,50,0.08)]">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-deep">
          Question {IMPROVEMENT_FIELDS.findIndex((f) => f.key === activeKey) + 1} of {IMPROVEMENT_FIELDS.length}
        </p>
        <h2 className="mt-1 text-xl font-extrabold leading-snug text-ink">{activeField.question}</h2>
        {activeField.helper && <p className="mt-1 text-sm text-muted">{activeField.helper}</p>}

        <div className="mt-4">
          {activeField.type === "money" ? (
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 select-none font-semibold text-muted">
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
          <p className="mt-2 text-xs font-semibold text-sky-ink">
            {activeField.type === "money"
              ? "Enter a number that is 0 or greater."
              : "That looks a little short. Add a bit more detail, or use the button below if this is really your answer."}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isValid}
            onClick={() => commit(activeKey, draftValue)}
            className="rounded-xl bg-coral-dark px-5 py-2.5 text-sm font-bold text-white transition hover:bg-coral disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue
          </button>
          {canForceTextAnswer && (
            <button
              type="button"
              onClick={() => commit(activeKey, draftValue)}
              className="text-sm font-bold text-sky-deep underline decoration-dotted underline-offset-4 hover:text-coral-dark"
            >
              This is my answer — continue anyway
            </button>
          )}
          {justSaved === activeKey && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" /> Saved
            </span>
          )}
        </div>
      </div>

      <div className="rounded-3xl border border-sky-soft bg-aqua-faint px-5 py-5">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-muted">Your answers so far</p>
        {answeredFields.length === 0 ? (
          <p className="mt-2 text-sm text-muted-soft">Nothing yet — your answers will show up here as you go.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {answeredFields.map((f) => (
              <li key={f.key} className="rounded-2xl border border-sky-soft bg-white px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-soft">{f.label}</p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                      {f.type === "money" ? `$${(Number(values[f.key]) || 0).toFixed(2)}` : values[f.key]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualFocusKey(f.key)}
                    aria-label={`Edit ${f.label}`}
                    className="flex-shrink-0 rounded-lg p-1.5 text-sky-deep hover:bg-aqua"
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
