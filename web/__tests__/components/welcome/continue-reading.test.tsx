/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { ContinueReading } from "@/components/welcome/continue-reading";
import { LocaleProvider } from "@/i18n";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...rest }, children),
  };
});

const renderIt = () =>
  render(
    <LocaleProvider>
      <ContinueReading />
    </LocaleProvider>,
  );

beforeEach(() => window.localStorage.clear());

describe("ContinueReading", () => {
  it("shows nothing to a first-time visitor", () => {
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });

  it("takes a returning reader back to the lesson they were in", () => {
    window.localStorage.setItem("ql-last", "01-foundations");
    window.localStorage.setItem("ql-total:01-foundations", "10");
    window.localStorage.setItem("ql-read:01-foundations", "0,1,2");
    renderIt();
    const link = screen.getByRole("link", { name: /^Continue: / });
    expect(link).toHaveAttribute("href", "/learn/01-foundations");
    expect(screen.getByText("3 of 10 chapters read")).toBeInTheDocument();
  });

  it("offers a finished lesson to read again", () => {
    window.localStorage.setItem("ql-last", "01-foundations");
    window.localStorage.setItem("ql-total:01-foundations", "2");
    window.localStorage.setItem("ql-read:01-foundations", "0,1");
    renderIt();
    expect(screen.getByRole("link", { name: /^Read again: / })).toBeInTheDocument();
  });

  it("ignores a remembered lesson that no longer exists", () => {
    window.localStorage.setItem("ql-last", "99-gone");
    window.localStorage.setItem("ql-total:99-gone", "4");
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });
});
