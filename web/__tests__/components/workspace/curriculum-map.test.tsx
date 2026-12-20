/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { CurriculumMap } from "@/components/workspace/curriculum-map";
import type { WorkspaceSection } from "@/lib/workspace";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const section = (over: Partial<WorkspaceSection>): WorkspaceSection => ({
  slug: "01-foundations",
  dirName: "01-foundations",
  title: "Foundations",
  index: 1,
  notebookCount: 5,
  runnableCount: 5,
  done: false,
  checks: { total: 20, tried: 9, retained: 3 },
  runnable: [],
  ...over,
});

describe("CurriculumMap", () => {
  it("shows each section's checks beside its reading status", () => {
    render(<CurriculumMap sections={[section({ done: true })]} sectionsDone={1} />);
    const row = screen.getByRole("link");
    expect(row.querySelector("[data-section-checks]")).toHaveTextContent("checks 9/20 · retained 3");
    // Read, and said so: the count does not replace the status word.
    expect(row).toHaveTextContent(/completed/i);
    expect(row).toHaveAccessibleName("Foundations — done. 9 of 20 checks tried, 3 retained");
  });

  it("counts a section that was read with nothing tried, and not one that has not been started", () => {
    const none = { total: 20, tried: 0, retained: 0 };
    const { unmount } = render(<CurriculumMap sections={[section({ done: true, checks: none })]} sectionsDone={1} />);
    expect(document.querySelector("[data-section-checks]")).toHaveTextContent("checks 0/20 · retained 0");
    unmount();
    render(<CurriculumMap sections={[section({ checks: none })]} sectionsDone={0} />);
    expect(document.querySelector("[data-section-checks]")).toBeNull();
  });

  it("shows no count for a section with no checks", () => {
    render(
      <CurriculumMap
        sections={[section({ checks: { total: 0, tried: 0, retained: 0 } })]}
        sectionsDone={0}
      />,
    );
    expect(document.querySelector("[data-section-checks]")).toBeNull();
    expect(screen.getByRole("link")).toHaveAccessibleName("Foundations — open");
  });
});
