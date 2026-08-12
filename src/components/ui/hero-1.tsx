"use client";

import * as React from "react";
import { Sparkles, Send } from "lucide-react";
import { ChronicleButton } from "@/components/ui/chronicle-button";
import { HomeBackgroundAnimation } from "@/components/ui/background-paths";

interface Hero1Props {
  logoSrc: string;
  onBack: () => void;
  onContinue: () => void;
  continueDisabled: boolean;
  children: React.ReactNode;
  // Controlled input (chat mode)
  inputValue?: string;
  onInputChange?: (val: string) => void;
  onInputSubmit?: () => void;
  inputDisabled?: boolean;
  inputPlaceholder?: string;
  badgeText?: string;
  title?: string;
  description?: string;
}

const Hero1 = ({
  logoSrc,
  onBack,
  onContinue,
  continueDisabled,
  children,
  inputValue,
  onInputChange,
  onInputSubmit,
  inputDisabled = false,
  inputPlaceholder = "Tip: Be specific for more accurate AI results.",
  badgeText = "Product Info Setup",
  title = "Tell LaunchPad About Your Product",
  description = "Chat with our AI to describe your idea.",
}: Hero1Props) => {
  const [internalText, setInternalText] = React.useState("");
  const controlled = onInputChange !== undefined;
  const value = controlled ? (inputValue ?? "") : internalText;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const prevDisabled = React.useRef(inputDisabled);

  // Re-focus input when AI finishes responding (inputDisabled flips false)
  React.useEffect(() => {
    if (prevDisabled.current && !inputDisabled) {
      inputRef.current?.focus();
    }
    prevDisabled.current = inputDisabled;
  }, [inputDisabled]);

  const handleChange = (v: string) => {
    if (controlled) onInputChange(v);
    else setInternalText(v);
  };

  const handleSubmit = () => {
    if (controlled && onInputSubmit && value.trim() && !inputDisabled) {
      onInputSubmit();
    }
  };

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-hidden launchpad-fade-in"
      style={{
        background:
          "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)",
      }}
    >
      <HomeBackgroundAnimation />
      <header className="flex items-center justify-between px-6 py-3 border-b border-sky-soft bg-white sticky top-0 z-20">
        <button
          onClick={onBack}
          className="min-h-11 rounded-xl border-2 border-muted-line bg-white px-4 text-ink font-semibold text-sm hover:bg-aqua active:scale-[0.98] transition-colors"
        >
          Back
        </button>
        <div className="flex items-center gap-2">
          <img src={logoSrc} width={150} height={150} alt="LaunchPad logo" />
          <div className="font-display font-semibold text-md">LaunchPad</div>
        </div>
        <div className="flex items-center gap-2">
          <ChronicleButton
            text="Continue"
            onClick={onContinue}
            hoverColor="#C6440F"
            customBackground="#E4551F"
            customForeground="#ffffff"
            hoverForeground="#ffffff"
            width="130px"
            borderRadius="999px"
            disabled={continueDisabled}
          />
        </div>
      </header>

      <main id="main-content" className="assistant-clearance relative z-10 flex flex-1 flex-col items-center px-4 py-4 text-center transition-[padding] sm:py-5">
        <div className="max-w-6xl mx-auto space-y-3 w-full">
          <div className="flex justify-center mt-1">
            <div className="bg-white rounded-full px-3.5 py-1.5 flex items-center gap-2 w-fit border-2 border-sky-soft shadow-soft">
              <span className="text-xs font-semibold flex items-center gap-2 text-ink">
                <span className="bg-coral p-1 rounded-full text-white">
                  <Sparkles className="w-3 h-3" />
                </span>
                {badgeText}
              </span>
            </div>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold leading-[0.97] tracking-tight text-ink">
            {title}
          </h1>

          <p className="text-base sm:text-xl text-muted">
            {description}
          </p>

          <div className="w-full max-w-3xl mx-auto text-left rounded-3xl border-2 border-sky-soft bg-white px-3 py-3 sm:px-4 sm:py-4 shadow-card">
            {/* Chat messages area */}
            <div>{children}</div>

            {/* Input bar */}
            <form
              className="flex justify-center mt-3"
              onSubmit={(event) => {
                event.preventDefault();
                handleSubmit();
              }}
            >
              <div className="relative w-full">
                <div
                  className={`bg-white rounded-2xl px-2.5 py-2.5 flex items-center border-2 border-sky-soft focus-within:border-coral shadow-soft transition-all ${
                    inputDisabled ? "opacity-60" : ""
                  }`}
                >
                  <button
                    className="h-9 w-9 rounded-xl bg-coral text-white flex items-center justify-center transition-all flex-shrink-0"
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  <input
                    ref={inputRef}
                    type="text"
                    value={value}
                    onChange={(e) => handleChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !inputDisabled) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    disabled={inputDisabled}
                    placeholder={inputPlaceholder}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="bg-white flex-1 outline-none text-ink placeholder-muted-soft pl-3 pr-2 text-[15px]"
                  />
                  {controlled && (
                    <button
                      disabled={inputDisabled || !value.trim()}
                      className="min-h-10 rounded-xl bg-coral-dark px-3 text-sm font-extrabold text-white hover:bg-coral-deeper disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.98] flex-shrink-0 inline-flex items-center gap-1.5"
                      type="submit"
                      aria-label="Send answer to setup chat"
                    >
                      <Send className="w-4 h-4" />
                      <span>Send</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

export { Hero1 };
