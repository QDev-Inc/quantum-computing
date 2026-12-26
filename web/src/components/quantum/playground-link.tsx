"use client";

import { useMemo } from "react";
import { LocaleLink } from "@/components/locale-link";
import { MAX_SHARE_SRC, encodeShareHash } from "@/lib/circuit-url";
import { useLocale } from "@/i18n";
import { parseProgram } from "./qsim-dsl";
import { gateLabel } from "./widget-ui";

/**
 * "Open in Playground": this card's circuit, in the tool that can change it.
 * The whole circuit travels in the link's fragment, which the playground
 * already reads (lib/circuit-url.ts), so the link is also text an AI agent can
 * follow or decode.
 *
 * A card with a question mounts this only once the learner has answered: the
 * playground shows a circuit's exact state, which is what the card asks for.
 *
 * The accessible name goes on to list the gates, because a lesson has several
 * of these links and each opens a different circuit.
 */
export function PlaygroundLink({
  source,
  theta,
  qubits,
  className = "",
}: {
  /** The circuit, in the qsim language the playground edits. */
  source: string;
  /** The slider's angle, for a circuit that binds one. */
  theta?: number;
  /**
   * How many qubits the card works on. The playground counts them from the
   * text, so a circuit that leaves one idle gets a `qubits` line to keep the
   * state the same size in both places.
   */
  qubits?: number;
  className?: string;
}) {
  const { t } = useLocale();
  const text = source.trim();
  const program = useMemo(() => parseProgram(text), [text]);
  const src = qubits !== undefined && program.n < qubits ? `qubits ${qubits}\n${text}` : text;
  // Nothing to open, or more than a link may carry: the playground would fall
  // back to its default circuit, which is not this card's.
  if (program.error || program.gates.length === 0 || src.length > MAX_SHARE_SRC) return null;

  const hash = encodeShareHash({ src, t: program.hasTheta ? theta : undefined });
  const label = t("widgets.common.openPlayground");
  return (
    <LocaleLink
      href={`/playground#${hash}`}
      // Every card would otherwise fetch the playground as it scrolls by.
      prefetch={false}
      aria-label={`${label}: ${program.gates.map(gateLabel).join(", ")}`}
      className={`inline-block text-action text-sm focus-ring ${className}`}
    >
      {label}
    </LocaleLink>
  );
}
