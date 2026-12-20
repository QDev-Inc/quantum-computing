/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import type { Element } from "hast";
import type { ComponentType, ReactNode } from "react";
import { MathDisplay } from "@/components/math-display";
import { makeComponents } from "@/components/markdown-components";
import { MATH_DISPLAY_TAG } from "@/lib/rehype-math-display";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "@/i18n";

jest.mock("next/navigation", () => ({ usePathname: () => "/learn/01-foundations" }));

function withWidths(scroll: number, client: number, body: () => void) {
  const scrollSpy = jest.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  const clientSpy = jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(client);
  try {
    body();
  } finally {
    scrollSpy.mockRestore();
    clientSpy.mockRestore();
  }
}

describe("MathDisplay", () => {
  beforeEach(() => localStorage.clear());

  it("is a labelled, focusable scroll region when the equation is wider than the column", () => {
    // The CNOT line at 390px: 654px of equation in a 350px box, reachable by
    // touch and by nothing else.
    withWidths(654, 350, () => {
      const { container } = render(<MathDisplay>CNOT</MathDisplay>);
      const box = container.firstElementChild!;
      expect(box).toHaveAttribute("tabindex", "0");
      expect(box).toHaveAttribute("role", "region");
      expect(box).toHaveAttribute("aria-label", "Equation, scrolls sideways");
      expect(box.className).toContain("focus-ring");
    });
  });

  it("adds no tab stop when the equation fits", () => {
    withWidths(300, 350, () => {
      const { container } = render(<MathDisplay>E = mc^2</MathDisplay>);
      const box = container.firstElementChild!;
      expect(box).not.toHaveAttribute("tabindex");
      expect(box).not.toHaveAttribute("role");
      expect(box).not.toHaveAttribute("aria-label");
    });
  });

  it("stays a span carrying KaTeX's class, so it can sit in a paragraph and keep KaTeX's layout", () => {
    const { container } = render(<MathDisplay>x</MathDisplay>);
    const box = container.firstElementChild!;
    expect(box.tagName).toBe("SPAN");
    expect(box).toHaveClass("katex-display");
    expect(box).toHaveClass("overflow-x-auto");
  });

  it("labels the region in Spanish for a Spanish reader", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    withWidths(654, 350, () => {
      const { container } = render(
        <LocaleProvider>
          <MathDisplay>CNOT</MathDisplay>
        </LocaleProvider>,
      );
      expect(container.firstElementChild).toHaveAttribute("aria-label", "Ecuación, se desplaza de lado");
    });
  });

  it("is what the lesson renderer mounts for a display equation", () => {
    const components = makeComponents(new Map()) as unknown as Record<
      string,
      ComponentType<{ node?: Element; children?: ReactNode }>
    >;
    const Display = components[MATH_DISPLAY_TAG];
    const { container } = render(<Display>x</Display>);
    expect(container.querySelector("span.katex-display")).not.toBeNull();
  });
});
