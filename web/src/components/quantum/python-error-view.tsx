"use client";

import { useLocale } from "@/i18n";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { exceptionText, type PythonErrorInfo } from "@/lib/python-error";

/**
 * A Python failure, laid out for the person who wrote the code: the line of
 * theirs that failed and the exception first, the offending source under a
 * syntax error and a Braket name where they reached for a Qiskit one. The
 * interpreter's whole traceback is PythonTraceback, below.
 *
 * Shared by the runnable cell and the Python challenge, which used to print
 * the raw traceback: a dozen frames of Pyodide's own files (and, in a
 * challenge, the grading harness) ahead of the one line that mattered.
 *
 * Everything Python wrote is whitespace-preserving. A challenge rendered its
 * error as ordinary prose, so the traceback's line breaks collapsed and a
 * syntax error's caret no longer pointed at anything.
 */
export function PythonErrorView({ info }: { info: PythonErrorInfo }) {
  const { t } = useLocale();
  const context = useScrollRegion<HTMLPreElement>(t("python.errorSource"));
  const error = exceptionText(info);
  const lead =
    info.line === null ? error : t("python.errorAtLine", { line: info.line, error });
  const caller = info.calledFrom.at(-1);
  const hint =
    info.hint?.kind === "rename"
      ? t(info.hint.angleLast ? "python.braketNameAngleLast" : "python.braketName", {
          from: info.hint.from,
          to: info.hint.to,
        })
      : info.hint?.kind === "module"
        ? t("python.notQiskit")
        : null;

  return (
    <div data-python-error className="font-mono text-[13px] leading-relaxed">
      <p className="m-0 whitespace-pre-wrap break-words text-(--text-primary)">{lead}</p>
      {info.context && (
        // A scroll region only if the source line is wider than the panel;
        // wrapping it would move the caret off its column.
        <pre {...context.regionProps} className={`m-0 mt-1 whitespace-pre text-(--text-secondary) ${context.regionProps.className}`}>
          {info.context}
        </pre>
      )}
      {caller !== undefined && (
        // The nearest caller only. A chain of them ("line 8, 5") read as a
        // list with no order, and a recursion would list hundreds; the
        // traceback has every frame.
        <p className="m-0 mt-1 font-sans text-sm text-(--text-secondary)">
          {t("python.calledFrom", { line: caller })}
        </p>
      )}
      {hint && <p className="m-0 mt-2 font-sans text-sm text-(--text-primary)">{hint}</p>}
    </div>
  );
}

/**
 * The interpreter's whole traceback, behind a native disclosure.
 *
 * Its own component because it must sit OUTSIDE the host's live region. Both
 * hosts announce the error from a role="status", which is polite and atomic:
 * any change inside it is read again in full. Opened inside that region, the
 * disclosure queued the lead line, the hint and every Pyodide frame for
 * speech. Render it as a sibling of the region.
 */
export function PythonTraceback({ info, className = "" }: { info: PythonErrorInfo; className?: string }) {
  const { t } = useLocale();
  return (
    <details data-python-traceback className={`font-mono text-[13px] leading-relaxed ${className}`}>
      <summary className="w-fit cursor-pointer rounded-control font-sans text-xs text-(--text-secondary) focus-ring">
        {t("python.showTraceback")}
      </summary>
      <pre
        tabIndex={0}
        role="region"
        aria-label={t("python.traceback")}
        className="m-0 mt-2 max-h-64 overflow-auto whitespace-pre rounded-control text-(--text-secondary) focus-ring"
      >
        {info.traceback}
      </pre>
    </details>
  );
}
