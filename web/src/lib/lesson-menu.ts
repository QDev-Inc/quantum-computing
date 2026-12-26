/**
 * Whether the lesson menu (the sidebar as a drawer, below lg) is open.
 *
 * The button that opens it sits in the site header's bar and the drawer sits
 * in the lesson page, two branches of the tree with no common client parent,
 * so the one bit they share lives here. Nothing is stored: a reload starts
 * with the drawer closed.
 */

let open = false;
const listeners = new Set<() => void>();

export function setLessonMenuOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((notify) => notify());
}

export function lessonMenuOpen(): boolean {
  return open;
}

export function subscribeLessonMenu(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
