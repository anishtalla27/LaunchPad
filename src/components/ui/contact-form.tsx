import { useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";

type ContactCategory = "" | "Question" | "Issue" | "Feedback" | "Other";

interface ContactFormState {
  name: string;
  email: string;
  category: ContactCategory;
  subject: string;
  message: string;
  website: string;
}

const emptyForm: ContactFormState = {
  name: "",
  email: "",
  category: "",
  subject: "",
  message: "",
  website: "",
};

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border-2 border-muted-line bg-white px-3.5 text-sm text-ink outline-none transition placeholder:text-muted-soft focus:border-sky-deep focus:ring-2 focus:ring-sky/20 disabled:cursor-not-allowed disabled:bg-aqua-faint";

export function ContactForm() {
  const [form, setForm] = useState<ContactFormState>(emptyForm);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const update = <Key extends keyof ContactFormState>(key: Key, value: ContactFormState[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (status !== "idle") {
      setStatus("idle");
      setErrorMessage("");
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("submitting");
    setErrorMessage("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, pageUrl: window.location.href }),
      });
      if (!response.ok) throw new Error("SUBMISSION_FAILED");
      setForm(emptyForm);
      setStatus("success");
    } catch {
      setStatus("error");
      setErrorMessage("We couldn't send your message right now. Please wait a moment and try again.");
    }
  };

  return (
    <div className="mt-5 border-t border-sky-soft pt-5">
      <h3 className="text-xl font-extrabold text-ink">Send LaunchPad a message</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Report a problem, ask a question, or share feedback. Name and message are required; everything else is optional.
      </p>
      <p className="mt-2 rounded-xl bg-aqua-faint px-3.5 py-3 text-xs leading-relaxed text-muted">
        Submissions are stored securely in Supabase so the LaunchPad operator can respond and improve the site. Do not include passwords, home or school addresses, payment details, or other sensitive information.
      </p>

      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold text-ink">
            Name <span aria-hidden="true" className="text-coral-dark">*</span>
            <input
              className={fieldClass}
              name="name"
              autoComplete="name"
              maxLength={80}
              required
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              disabled={status === "submitting"}
            />
          </label>
          <label className="text-sm font-bold text-ink">
            Email <span className="font-medium text-muted">(optional)</span>
            <input
              className={fieldClass}
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              disabled={status === "submitting"}
              placeholder="For a reply"
            />
          </label>
          <label className="text-sm font-bold text-ink">
            Message type <span className="font-medium text-muted">(optional)</span>
            <select
              className={fieldClass}
              name="category"
              value={form.category}
              onChange={(event) => update("category", event.target.value as ContactCategory)}
              disabled={status === "submitting"}
            >
              <option value="">Choose one</option>
              <option value="Question">Question</option>
              <option value="Issue">Issue</option>
              <option value="Feedback">Feedback</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label className="text-sm font-bold text-ink">
            Subject <span className="font-medium text-muted">(optional)</span>
            <input
              className={fieldClass}
              name="subject"
              maxLength={120}
              value={form.subject}
              onChange={(event) => update("subject", event.target.value)}
              disabled={status === "submitting"}
              placeholder="A short summary"
            />
          </label>
        </div>

        <label className="block text-sm font-bold text-ink">
          Message <span aria-hidden="true" className="text-coral-dark">*</span>
          <textarea
            className={`${fieldClass} min-h-32 resize-y py-3`}
            name="message"
            maxLength={2000}
            required
            value={form.message}
            onChange={(event) => update("message", event.target.value)}
            disabled={status === "submitting"}
            placeholder="Tell us what happened or what you would like to know."
          />
        </label>

        <div className="hidden" aria-hidden="true">
          <input
            name="website"
            aria-label="Leave this field blank"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(event) => update("website", event.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={status === "submitting"}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-coral-dark px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {status === "submitting" ? "Sending…" : "Send message"}
          </button>
          <div className="min-h-6 text-sm font-bold" aria-live="polite">
            {status === "success" ? (
              <p className="inline-flex items-center gap-2 text-success"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Message sent. Thank you!</p>
            ) : null}
            {status === "error" ? <p className="text-danger">{errorMessage}</p> : null}
          </div>
        </div>
      </form>
    </div>
  );
}
