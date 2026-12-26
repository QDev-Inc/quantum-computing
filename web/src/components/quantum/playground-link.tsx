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
  className = "",
}: {
  /** The circuit, in the qsim language the playground edits. */
  source: string;
  /** The slider's angle, for a circuit that binds one. */
  theta?: number;
  className?: string;
}) {
  const { t } = useLocale();
  const src = source.trim();
  const program = useMemo(() => parseProgram(src), [src]);
  // Nothing to open, or more than a link may carry: the playground would fall
  // back to its default circuit, which is not this card's.
  if (program.error || program.gates.length === 0 || src.length > MAX_SHARE_SRC) return null;

  const hash = encodeShareHash({ src, t: program.hasTheta ? theta : undefined });
  const text = t("widgets.common.openPlayground");
  return (
    <LocaleLink
      href={`/playground#${hash}`}
      // Every card would otherwise fetch the playground as it scrolls by.
      prefetch={false}
      aria-label={`${text}: ${program.gates.map(gateLabel).join(", ")}`}
      className={`inline-block text-action text-sm focus-ring ${className}`}
    >
      {text}
    </LocaleLink>
  );
}
