/* The QDEV mark: a Q discretised onto a four-by-four grid, copied from the
   Quantum Design System (assets/logo-currentColor.svg in qdev-home). Always
   monochrome in currentColor, axis-aligned, and alone: never rotated,
   outlined, recoloured, or given gaps. The system forbids a wordmark; where a
   name is needed, the product's lockup or the domain in mono sits beside it. */
export function LogoMark({
  className,
  size = 20,
  label,
}: {
  className?: string;
  size?: number;
  /** Accessible name for a standalone mark; omit where a labelled parent
      (nav link, heading) already names it and the mark is decorative. */
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
      className={className}
    >
      <path d="M6 0h12v6H6z M0 6h6v12H0z M18 6h6v6h-6z M6 18h6v6H6z M18 18h6v6h-6z" />
    </svg>
  );
}
