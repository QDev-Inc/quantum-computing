import { Fragment, type ReactNode } from "react";

/**
 * A translated sentence with elements inside it.
 *
 * The dictionary holds the whole sentence, so each language orders it its own
 * way: "Enough for {{count}} more shots." Pass the string as t() returned it
 * with the element slots left unfilled (t leaves an unknown {{name}} in
 * place), and the node for each slot. Values that are plain text go through
 * t() as usual.
 */
export function rich(template: string, slots: Record<string, ReactNode>): ReactNode {
  const parts = template.split(/\{\{(\w+)\}\}/g);
  return parts.map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <Fragment key={i}>{part in slots ? slots[part] : `{{${part}}}`}</Fragment>
    ),
  );
}
