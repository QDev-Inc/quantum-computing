// Shared class tokens for the playground bench's small controls, so the five
// panels can't drift on button chrome. Sibling in spirit to widget-ui's
// primary/secondaryActionClass, sized down for a dense bench (text-xs rows).

/** Small secondary action (Download, Resample, Load, Save, preset buttons). */
export const benchButtonClass =
  "rounded-control border border-(--bd) px-2.5 py-1 text-xs font-medium " +
  "text-(--text-body) hover:bg-(--surface-accent-subtle) hover:border-(--bd-2) " +
  "interactive focus-ring";

/** Small mono field (seed, circuit name inherits sizing per control). */
export const benchFieldClass =
  "rounded-control border border-(--bd) bg-(--field) text-(--text-primary) " +
  "focus-ring";

/** Tiny uppercase group label for palette / preset rows. */
export const benchGroupLabelClass = "eyebrow eyebrow-mut w-16 shrink-0";
