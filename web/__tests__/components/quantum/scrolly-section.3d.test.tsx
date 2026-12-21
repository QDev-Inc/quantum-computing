/**
 * @jest-environment jsdom
 *
 * The Explorable (3D) branch of ScrollySection (see
 * bloch-builder-widget.3d.test.tsx for the mock rationale). The scroll
 * choreography stays at beat 0 here — jsdom zeroes getBoundingClientRect, so
 * progress never advances; we only assert the AT-visible vector readout
 * beside the aria-hidden canvas.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { ScrollySection } from "@/components/quantum/scrolly-section";

jest.mock("@/components/quantum/use-display-caps", () => ({
  usePrefersReducedMotion: () => false,
  useWebGL: () => true,
}));
jest.mock("@/components/quantum/bloch-sphere-3d", () => ({
  __esModule: true,
  default: () => <div data-testid="sphere-3d" />,
}));

const SOURCE = JSON.stringify({
  beats: [{ caption: "Ground state.", theta: 0 }, { caption: "Equator.", theta: Math.PI / 2 }],
});

describe("ScrollySection (Explorable 3D branch)", () => {
  it("keeps the Bloch-vector text equivalent beside the sphere", () => {
    render(<ScrollySection source={SOURCE} />);
    // First beat theta=0 -> |0>: z=+1.
    expect(screen.getByText(/bloch vector x 0\.00, y 0\.00, z 1\.00/i)).toBeInTheDocument();
  });

  it("keeps the sr readout outside the aria-live beat column", () => {
    render(<ScrollySection source={SOURCE} />);
    expect(screen.getByText(/bloch vector/i).closest('[aria-live]')).toBeNull();
  });

  it("lists every caption in order, none hidden, with the shown one as the current step", () => {
    render(<ScrollySection source={SOURCE} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Ground state.", "Equator."]);
    for (const li of items) expect(li).not.toHaveAttribute("aria-hidden");
    expect(items[0]).toHaveAttribute("aria-current", "step");
    expect(items[1]).not.toHaveAttribute("aria-current");
    expect(items[1]).toHaveClass("sr-only");
  });

  it("moves to the next and previous beat with buttons", () => {
    const scrollTo = jest.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    render(<ScrollySection source={SOURCE} />);
    const prev = screen.getByRole("button", { name: "Previous beat" });
    const next = screen.getByRole("button", { name: "Next beat" });
    expect(prev).toBeDisabled();
    fireEvent.click(next);
    expect(scrollTo).toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")[1]).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("status")).toHaveTextContent("Beat 2 / 2");
    expect(next).toBeDisabled();
    fireEvent.click(prev);
    expect(screen.getAllByRole("listitem")[0]).toHaveAttribute("aria-current", "step");
  });
});
