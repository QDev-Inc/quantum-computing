"use client";

import { useLocale } from "@/i18n";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { exceptionText, type PythonErrorInfo } from "@/lib/python-error";

/**
 * A Python failure, laid out for the person who wrote the code: the line of
 * theirs that failed and the exception first, the offending source under a
 * syntax error, a Braket name where they reached for a Qiskit one, and the
 * interpreter's whole traceback behind a native disclosure.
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
  const hint =
    info.hint?.kind === "rename"
      ? t("python.braketName", { from: info.hint.from, to: info.hint.to })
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
      {info.calledFrom.length > 0 && (
        <p className="m-0 mt-1 font-sans text-sm text-(--text-secondary)">
          {t("python.calledFrom", { lines: info.calledFrom.join(", ") })}
        </p>
      )}
      {hint && <p className="m-0 mt-2 font-sans text-sm text-(--text-primary)">{hint}</p>}
      <details className="mt-2">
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
    </div>
  );
}
