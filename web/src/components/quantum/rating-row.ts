import type { Rating } from "@/lib/review-schedule";

// The self-rating strip, as the quiz and the applied task draw it. Four words
// on one button form: choices of equal standing, none tinted ahead of another.
export const RATING_TONE =
  "border-(--bd) text-(--text-primary) hover:border-(--bd-2) hover:bg-(--surface-accent-subtle)";
// The rating last given stays visibly chosen (filled, the one form a
// selection takes) and is announced as pressed.
export const RATING_CHOSEN = "border-(--accent) bg-(--accent) text-(--text-on-accent)";
export const RATING_ORDER: Rating[] = ["again", "hard", "good", "easy"];
