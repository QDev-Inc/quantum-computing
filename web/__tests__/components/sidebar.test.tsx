/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { Sidebar as Drawer } from "@/components/sidebar";
import { LessonMenuButton } from "@/components/lesson-menu-button";
import { setLessonMenuOpen } from "@/lib/lesson-menu";
import { sectionCheckIds } from "@/lib/check-map";
import {
  DRAWER_INERT_REGION_IDS,
  SITE_HEADER_ID,
  SITE_LINKS_ROW_ID,
  LESSON_CONTENT_ID,
  SITE_FOOTER_ID,
  TUTOR_TRIGGER_ID,
} from "@/lib/layout-regions";

// SidebarItem navigates via TransitionLink (View Transitions). Mock it to a
// plain anchor so the test doesn't need a mounted app router — but keep the
// REAL isModifiedClick, so the drawer's "should this click close me?" guard is
// actually exercised. (No next/link mock: Sidebar renders no raw Link — if one
// ever creeps back in, the resulting failure IS the signal.)
jest.mock("@/components/transition-link", () => {
  const React = require("react");
  const actual = jest.requireActual("@/components/transition-link");
  return {
    __esModule: true,
    isModifiedClick: actual.isModifiedClick,
    TransitionLink: ({
      href,
      children,
      onClick,
      ...props
    }: {
      href: string;
      children: React.ReactNode;
      onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
    }) =>
      React.createElement(
        "a",
        {
          href,
          onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
            onClick?.(e);
            // jsdom cannot navigate; swallow the default after the consumer's
            // handler ran (its defaultPrevented check must see the raw click).
            e.preventDefault();
          },
          ...props,
        },
        children
      ),
  };
});

let mockPathname = "/learn/01-foundations";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

/** The drawer with the button that opens it, which the site header renders. */
function Sidebar() {
  return (
    <>
      <LessonMenuButton />
      <Drawer />
    </>
  );
}

/** The drawer alongside stand-ins for every layout region it must inert. */
function renderWithChrome() {
  return render(
    <>
      <header id={SITE_HEADER_ID}>
        <LessonMenuButton />
        <a href="#brand">brand</a>
      </header>
      <nav id={SITE_LINKS_ROW_ID}>
        <a href="#site">site link</a>
      </nav>
      <div id={LESSON_CONTENT_ID}>
        <a href="#lesson">lesson link</a>
      </div>
      <footer id={SITE_FOOTER_ID}>
        <a href="#footer-link">footer link</a>
      </footer>
      <button id={TUTOR_TRIGGER_ID}>Ask</button>
      <Drawer />
    </>
  );
}

function getToggle() {
  return screen.getByRole("button", { name: "Lesson menu" });
}

/** The X the open drawer carries. */
function getClose() {
  return screen.getByRole("button", { name: "Close lesson menu" });
}

async function openDrawer() {
  await act(async () => {
    getToggle().click();
  });
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
}

describe("Sidebar", () => {
  beforeEach(() => {
    mockPathname = "/learn/01-foundations";
    localStorage.clear();
    document.body.style.overflow = "";
    act(() => setLessonMenuOpen(false));
  });

  it("should render the 'Learning Path' heading", () => {
    render(<Sidebar />);
    expect(screen.getByText("Learning Path")).toBeInTheDocument();
  });

  it("should render all 8 section links", () => {
    render(<Sidebar />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(8);
  });

  it("should render each section title", () => {
    render(<Sidebar />);
    expect(
      screen.getByText("Linear Algebra: The Math Behind Quantum Computing")
    ).toBeInTheDocument();
    expect(screen.getByText("Quantum Computing Foundations")).toBeInTheDocument();
    expect(screen.getByText("Quantum Hardware on Amazon Braket")).toBeInTheDocument();
    expect(screen.getByText("Quantum Algorithms")).toBeInTheDocument();
    expect(screen.getByText("Quantum Machine Learning")).toBeInTheDocument();
    expect(screen.getByText("Quantum Chemistry & Biochemistry")).toBeInTheDocument();
    expect(screen.getByText("Production Hybrid Quantum-Classical Jobs")).toBeInTheDocument();
  });

  it("shows each title in full instead of cutting it to one line", () => {
    // `truncate` left "Prerequisites: From Zero to…" and "Production Hybrid
    // Quantum-Cl…": the words that tell two rows apart were the ones cut.
    render(<Sidebar />);
    const title = screen.getByText("Production Hybrid Quantum-Classical Jobs");
    expect(title.className).not.toMatch(/\btruncate\b/);
    expect(title.className).not.toMatch(/line-clamp/);
  });

  it("should link each section to /learn/{slug}", () => {
    render(<Sidebar />);
    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/learn/00-linear-algebra");
    expect(links[1]).toHaveAttribute("href", "/learn/00-prereqs");
    expect(links[2]).toHaveAttribute("href", "/learn/01-foundations");
    expect(links[7]).toHaveAttribute("href", "/learn/06-hybrid-jobs");
  });

  it("should render the mobile toggle button", () => {
    render(<Sidebar />);
    expect(getToggle()).toBeInTheDocument();
  });

  it("should expose the drawer open state via aria-expanded on the toggle", async () => {
    render(<Sidebar />);
    const toggle = getToggle();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await openDrawer();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("should close the mobile drawer when Escape is pressed", async () => {
    const { container } = render(<Sidebar />);
    await openDrawer();
    const aside = container.querySelector("aside");
    expect(aside!.className).toContain("translate-x-0");
    await pressEscape();
    expect(aside!.className).toContain("-translate-x-full");
  });

  it("should show the sidebar with translated class when mobile toggle is clicked", async () => {
    const { container } = render(<Sidebar />);
    const aside = container.querySelector("aside");

    // Initially sidebar is off-screen on mobile
    expect(aside!.className).toContain("-translate-x-full");

    await openDrawer();

    // After toggle, sidebar slides in
    expect(aside!.className).toContain("translate-x-0");
    expect(aside!.className).not.toContain("-translate-x-full");
  });

  it("should remove the closed drawer from the tab order and a11y tree below lg", async () => {
    // A transform alone leaves the 7 off-screen links tabbable; the closed
    // state must also carry visibility:hidden (max-lg scoped, so the
    // always-visible desktop sidebar is untouched).
    const { container } = render(<Sidebar />);
    const aside = container.querySelector("aside");
    expect(aside!.className).toContain("max-lg:invisible");

    await openDrawer();
    expect(aside!.className).toContain("max-lg:visible");
    expect(aside!.className).not.toContain("max-lg:invisible");

    await pressEscape();
    expect(aside!.className).toContain("max-lg:invisible");
  });

  it("should show the overlay when sidebar is open", async () => {
    const { container } = render(<Sidebar />);

    // No overlay initially
    expect(container.querySelector("[class*='bg-(--bg-overlay)']")).not.toBeInTheDocument();

    await openDrawer();

    // Overlay appears
    expect(container.querySelector("[class*='bg-(--bg-overlay)']")).toBeInTheDocument();
  });

  it("should close the sidebar when the overlay is clicked", async () => {
    const { container } = render(<Sidebar />);
    await openDrawer();

    const overlay = container.querySelector("[class*='bg-(--bg-overlay)']");
    expect(overlay).toBeInTheDocument();

    await act(async () => {
      overlay!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const aside = container.querySelector("aside");
    expect(aside!.className).toContain("-translate-x-full");
  });

  it("should keep the drawer open when a link is opened in a new tab via a modified click", async () => {
    const { container } = render(<Sidebar />);
    await openDrawer();
    const aside = container.querySelector("aside")!;
    const link = aside.querySelector("a")!;

    // Cmd-click = background-tab navigation; nothing navigated HERE, so the
    // drawer must not slide shut under the reader.
    await act(async () => {
      fireEvent.click(link, { metaKey: true });
    });
    expect(aside.className).toContain("translate-x-0");

    // A plain click does navigate — the drawer closes.
    await act(async () => {
      fireEvent.click(link);
    });
    expect(aside.className).toContain("-translate-x-full");
  });

  it("should display the zero-padded index for each section", () => {
    render(<Sidebar />);
    expect(screen.getByText("00")).toBeInTheDocument();
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("05")).toBeInTheDocument();
  });

  it("should highlight the active section based on the current pathname", () => {
    mockPathname = "/learn/03-algorithms";
    render(<Sidebar />);
    const activeLink = screen.getByText("Quantum Algorithms").closest("a");
    // The active item is ink on a tint; the system has no per-section hue.
    expect(activeLink!.className).toContain("text-(--text-primary)");
    expect(activeLink!.className).toContain("bg-(--surface-accent-subtle)");
  });

  it("should not highlight non-active sections", () => {
    mockPathname = "/learn/03-algorithms";
    render(<Sidebar />);
    const inactiveLink = screen.getByText("Quantum Computing Foundations").closest("a");
    expect(inactiveLink!.className).not.toContain("bg-(--surface-accent-subtle)");
  });

  it("should expose an overall progress bar reflecting completed sections", () => {
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("qc:section:02-hardware", "1");
    render(<Sidebar />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "2");
    expect(bar).toHaveAttribute("aria-valuemax", "8");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
  });

  it("should report zero completed sections by default", () => {
    render(<Sidebar />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });

  it("should mark a completed section in the nav for screen readers", () => {
    localStorage.setItem("qc:section:03-algorithms", "1");
    render(<Sidebar />);
    const completedLink = screen.getByText("Quantum Algorithms").closest("a");
    expect(completedLink).toHaveTextContent(/completed/i);
  });

  it("should not mark an unfinished section as completed", () => {
    localStorage.setItem("qc:section:03-algorithms", "1");
    render(<Sidebar />);
    const otherLink = screen.getByText("Quantum Machine Learning").closest("a");
    expect(otherLink).not.toHaveTextContent(/completed/i);
  });

  // The open drawer claims role="dialog" + aria-modal. These tests pin the
  // behaviors that make that claim truthful — inert background (via the
  // shared layout-region id contract), body scroll lock, focus management,
  // and the Tab cycle — so a landmark rename or layout addition fails a test
  // instead of silently shipping a hollow modal.
  describe("modal contract while the drawer is open", () => {
    it("marks every background region inert on open and releases all of them on close", async () => {
      renderWithChrome();
      for (const id of DRAWER_INERT_REGION_IDS) {
        expect(document.getElementById(id)).not.toHaveAttribute("inert");
      }

      await openDrawer();
      for (const id of DRAWER_INERT_REGION_IDS) {
        expect(document.getElementById(id)).toHaveAttribute("inert");
      }

      await pressEscape();
      for (const id of DRAWER_INERT_REGION_IDS) {
        expect(document.getElementById(id)).not.toHaveAttribute("inert");
      }
    });

    it("covers the footer and the tutor pill, not just header and lesson body", () => {
      // Guard against the contract re-drifting to a subset: the region list
      // itself must include all four layout chrome pieces.
      expect(DRAWER_INERT_REGION_IDS).toEqual(
        expect.arrayContaining([
          SITE_HEADER_ID,
          SITE_LINKS_ROW_ID,
          LESSON_CONTENT_ID,
          SITE_FOOTER_ID,
          TUTOR_TRIGGER_ID,
        ])
      );
    });

    it("locks body scroll while open and restores it on close", async () => {
      renderWithChrome();
      expect(document.body.style.overflow).toBe("");

      await openDrawer();
      expect(document.body.style.overflow).toBe("hidden");

      await pressEscape();
      expect(document.body.style.overflow).toBe("");
    });

    it("moves focus into the drawer on open and returns it to the toggle on close", async () => {
      const { container } = renderWithChrome();
      await openDrawer();
      expect(document.activeElement).toBe(container.querySelector("aside"));

      await pressEscape();
      expect(document.activeElement).toBe(getToggle());
    });

    it("leaves visibility out of the opening transition, so the browser accepts that focus", async () => {
      const { container } = renderWithChrome();
      const classes = () => container.querySelector("aside")!.className.split(/\s+/);
      expect(classes()).toContain("transition-[transform,visibility]");
      await openDrawer();
      expect(classes()).toContain("transition-transform");
      expect(classes()).not.toContain("transition-[transform,visibility]");
    });

    it("closes when the screen grows to where the sidebar is always shown", async () => {
      const original = window.matchMedia;
      const listeners = new Set<() => void>();
      const query = {
        matches: false,
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      };
      window.matchMedia = jest.fn((media: string) => {
        expect(media).toBe("(min-width: 64rem)");
        return query as unknown as MediaQueryList;
      });
      try {
        renderWithChrome();
        await openDrawer();
        expect(document.getElementById(LESSON_CONTENT_ID)).toHaveAttribute("inert");
        query.matches = true;
        await act(async () => listeners.forEach((fn) => fn()));
        expect(document.getElementById(LESSON_CONTENT_ID)).not.toHaveAttribute("inert");
        expect(document.body.style.overflow).toBe("");
        expect(listeners.size).toBe(0);
      } finally {
        window.matchMedia = original;
      }
    });

    it("closes from its own X, which covers the inert menu button", async () => {
      const { container } = renderWithChrome();
      expect(screen.queryByRole("button", { name: "Close lesson menu" })).toBeNull();
      await openDrawer();
      await act(async () => {
        getClose().click();
      });
      expect(container.querySelector("aside")!.className).toContain("-translate-x-full");
      // Focus is refused inside inert content, so it moves after the header is live again.
      expect(document.activeElement).toBe(getToggle());
    });

    it("does not stay open for the next lesson when the page is left with it open", async () => {
      const { unmount } = render(<Sidebar />);
      await openDrawer();
      unmount();
      const { container } = render(<Sidebar />);
      expect(container.querySelector("aside")!.className).toContain("-translate-x-full");
    });

    it("wraps Tab from the last drawer link back to the X close button", async () => {
      const { container } = renderWithChrome();
      await openDrawer();
      const links = container.querySelectorAll<HTMLElement>("aside a");
      const lastLink = links[links.length - 1];

      await act(async () => {
        lastLink.focus();
      });
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
      });

      // The visible X close affordance is INSIDE the Tab cycle.
      expect(document.activeElement).toBe(getClose());
    });

    it("wraps Shift+Tab from the X close button to the last drawer link", async () => {
      const { container } = renderWithChrome();
      await openDrawer();
      const links = container.querySelectorAll<HTMLElement>("aside a");
      const lastLink = links[links.length - 1];

      await act(async () => {
        getClose().focus();
      });
      await act(async () => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Tab", shiftKey: true })
        );
      });

      expect(document.activeElement).toBe(lastLink);
    });
  });

  describe("a section's checks", () => {
    const ids = sectionCheckIds("03-algorithms");
    const label = () =>
      screen.getByText("Quantum Algorithms").closest("a")!.querySelector("[data-section-checks]");
    /** A card graded once: tried. With `stability` at three weeks: retained. */
    const store = (id: string, stability = 1) =>
      localStorage.setItem(
        `qc:card:${id}`,
        JSON.stringify({ reps: 1, lapses: 0, stability, difficulty: 5, dueEpochDay: 99999, lastEpochDay: 1 }),
      );

    it("says nothing for a section that has not been started", () => {
      render(<Sidebar />);
      expect(label()).toBeNull();
    });

    it("counts tried and retained beside a section marked complete by reading alone", () => {
      localStorage.setItem("qc:section:03-algorithms", "1");
      render(<Sidebar />);
      expect(label()).toHaveTextContent(`checks 0/${ids.length} · retained 0`);
      // The reading mark is still there: "complete" has not changed meaning.
      expect(screen.getByText("Quantum Algorithms").closest("a")).toHaveTextContent(/completed/i);
    });

    it("counts a tried check and a retained one, and only this section's", () => {
      store(ids[0]);
      store(ids[1], 21);
      store(ids[2], 20);
      store(sectionCheckIds("04-quantum-ml")[0], 30);
      render(<Sidebar />);
      expect(label()).toHaveTextContent(`checks 3/${ids.length} · retained 1`);
      expect(label()).toHaveTextContent(`3 of ${ids.length} checks tried, 1 retained`);
    });

    it("updates when a check is graded", () => {
      store(ids[0]);
      render(<Sidebar />);
      expect(label()).toHaveTextContent(`checks 1/${ids.length}`);
      act(() => {
        store(ids[1]);
        window.dispatchEvent(new Event("qc-progress"));
      });
      expect(label()).toHaveTextContent(`checks 2/${ids.length}`);
    });

    it("explains the two words in plain sight, once a count is on show", () => {
      const { unmount } = render(<Sidebar />);
      expect(document.querySelector("[data-checks-help]")).toBeNull();
      unmount();
      store(ids[0]);
      render(<Sidebar />);
      const help = document.querySelectorAll("[data-checks-help]");
      expect(help).toHaveLength(1);
      // Text on the page, where touch and a keyboard reach it; not a tooltip.
      expect(help[0]).toHaveTextContent(
        "Tried: you answered it and it was graded. Retained: its review interval has reached three weeks.",
      );
      expect(label()).not.toHaveAttribute("title");
    });

    it("counts a section with a chapter read and nothing tried, as /workspace does", () => {
      localStorage.setItem("ql-total:03-algorithms", "9");
      localStorage.setItem("ql-read:03-algorithms", "0");
      render(<Sidebar />);
      expect(label()).toHaveTextContent(`checks 0/${ids.length} · retained 0`);
      expect(document.querySelector("[data-checks-help]")).not.toBeNull();
    });

    it("counts a circuit check answered wrong as tried, when it is marked", () => {
      const circuit = ids.find((id) => id.startsWith("challenge:"))!;
      render(<Sidebar />);
      expect(label()).toBeNull();
      act(() => {
        localStorage.setItem("ql-tried:anon", JSON.stringify([circuit]));
        window.dispatchEvent(new Event("qc-progress"));
      });
      expect(label()).toHaveTextContent(`checks 1/${ids.length} · retained 0`);
    });
  });
});
