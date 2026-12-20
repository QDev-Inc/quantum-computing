/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { makeComponents } from "@/components/markdown-components";
import { ChaptersProvider, LessonChapter } from "@/components/lesson-chapters";
import { LocaleProvider } from "@/i18n";
import { resetArrivalForTests } from "@/lib/lesson-position";

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };
const H1 = makeComponents(new Map()).h1 as (props: AnyProps) => React.ReactElement;

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = jest.fn();
  window.scrollTo = jest.fn();
  resetArrivalForTests();
});

describe("a lesson's title", () => {
  it("is followed by the Resume link for a reader with a place to return to", () => {
    window.localStorage.setItem("ql-pos:a-lesson", JSON.stringify({ open: [1], chapter: 1, block: 2, offset: 30 }));
    render(
      <LocaleProvider>
        <ChaptersProvider lesson="a-lesson">
          {H1({ children: "Foundations" })}
          {["One", "Two"].map((title, index) => (
            <LessonChapter key={title} index={index} total={2} minutes={3} widgets={0} slug={`c${index}`} title={title}>
              <p>Body</p>
            </LessonChapter>
          ))}
        </ChaptersProvider>
      </LocaleProvider>,
    );
    const title = screen.getByRole("heading", { level: 1, name: "Foundations" });
    const link = screen.getByRole("button", { name: "Resume: 02 Two" });
    expect(title.nextElementSibling).toBe(link.parentElement);
  });

  it("is a plain heading outside a lesson", () => {
    const { container } = render(H1({ children: "Changelog" }));
    expect(container.innerHTML).toBe("<h1>Changelog</h1>");
  });
});
