"use client";

import { useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import { useLocale } from "@/i18n";
import { readEditorPlain, setEditorPlain, subscribeEditorPlain } from "@/lib/editor-plain";

const INDENT = "    ";

/** The browser's plain-text preference for runnable cells; false on the server. */
export function useEditorPlain(): [boolean, (on: boolean) => void] {
  const plain = useSyncExternalStore(subscribeEditorPlain, readEditorPlain, () => false);
  return [plain, setEditorPlain];
}

/**
 * The switch between Monaco and a plain textarea. Pressed is filled, the
 * design system's form for an option that is on.
 */
export function PlainTextSwitch({ plain, onChange }: { plain: boolean; onChange: (on: boolean) => void }) {
  const { t } = useLocale();
  return (
    <button
      type="button"
      aria-pressed={plain}
      onClick={() => onChange(!plain)}
      className={`whitespace-nowrap rounded-control border px-2.5 py-1 text-xs font-medium interactive focus-ring ${
        plain ? "surface-accent border-transparent" : "border-(--bd) text-caption hover:text-(--ink)"
      }`}
    >
      {t("widgets.editor.plain")}
    </button>
  );
}

/**
 * A plain textarea bound to the same code as the Monaco editor, for screen
 * readers, voice input and agents that type into a field. Tab inserts four
 * spaces; Escape arms the next Tab to leave the field, as in Monaco.
 */
export function PlainCodeArea({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useLocale();
  const tabLeaves = useRef(false);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      tabLeaves.current = true;
      return;
    }
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) {
      tabLeaves.current = false;
      return;
    }
    if (tabLeaves.current) {
      tabLeaves.current = false;
      return; // let the browser move focus on
    }
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: start, selectionEnd: end } = el;
    const next = value.slice(0, start) + INDENT + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + INDENT.length;
    });
  };

  return (
    <div>
      <textarea
        value={value}
        aria-label={t("widgets.editor.aria")}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => (tabLeaves.current = false)}
        onKeyDown={onKeyDown}
        rows={Math.max(6, value.split("\n").length + 1)}
        className="block w-full resize-y border-0 bg-(--field) px-4 py-3 font-mono text-[13px] leading-relaxed text-(--ink) focus-ring"
      />
      <p className="border-t border-(--bd) px-4 py-1.5 text-[11px] leading-relaxed text-caption">
        {t("widgets.editor.plainKeyboard")}
      </p>
    </div>
  );
}
