import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, ChevronDown } from "lucide-react";

export function ClipPrompt({
  prompt,
  heading = "Prompt",
  expanded = false,
}: {
  prompt: string;
  heading?: string;
  expanded?: boolean;
}) {
  const [open, toggle] = useState(expanded);
  const [status, set] = useState<"idle" | "copied" | "manual">("idle");
  const fallback = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (status === "manual") fallback.current?.select();
    if (status === "copied") {
      const timer = setTimeout(() => set("idle"), 2000);
      return () => clearTimeout(timer);
    }
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      set("copied");
    } catch {
      set("manual");
      fallback.current?.select();
    }
  }
  return (
    <div className="clipPrompt">
      <div className="line">
        <button aria-expanded={open} onClick={() => toggle(!open)}>
          {heading}
          <ChevronDown />
        </button>
        <button className="copyPrompt" onClick={copy} aria-live="polite">
          {status === "copied" ? (
            <>
              <Check />
              Copied
            </>
          ) : (
            <>
              <Copy />
              Copy prompt
            </>
          )}
        </button>
      </div>
      {status === "manual" ? (
        <>
          <small>Copy the selected text with ⌘C or Ctrl+C.</small>
          <textarea
            ref={fallback}
            readOnly
            aria-label="Full prompt"
            value={prompt}
            onFocus={(e) => e.target.select()}
          />
        </>
      ) : (
        <p className={open ? "" : "clamped"}>{prompt}</p>
      )}
    </div>
  );
}
