/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import { LessonChapter } from "@/components/lesson-chapters";
import { ReviewCard } from "@/components/quantum/review-card";
import { Challenge } from "@/components/quantum/challenge";
import { Quiz } from "@/components/quantum/quiz";
import { cardSource, quizQuestion } from "../_support/marked";
import { getCardContent, lessonHref, setCardContent } from "@/lib/review-store";

/**
 * A card records the lesson chapter it was met in, once, and only where that
 * is true: inside a chapter, on a lesson page, and never on /review.
 */

const card = cardSource("loc-1", { prompt: "What is a qubit?" });
const challenge = JSON.stringify({
  id: "loc-ch",
  prompt: "Prepare |+>.",
  qubits: 1,
  target: { program: "H 0" },
});

function Chapter({ slug = "the-qubit", title = "The qubit", children }: { slug?: string; title?: string; children: React.ReactNode }) {
  return (
    <LessonChapter index={0} total={1} minutes={3} widgets={1} slug={slug} title={title}>
      {children}
    </LessonChapter>
  );
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/learn/01-foundations");
});

describe("where a card was met", () => {
  it("is the chapter around it on a lesson page", () => {
    render(<Chapter><ReviewCard source={card} /></Chapter>);
    expect(getCardContent("loc-1")).toMatchObject({
      prompt: "What is a qubit?",
      href: "/learn/01-foundations#the-qubit",
      chapter: "The qubit",
    });
  });

  it("is recorded by a graded widget too, beside its kind and source", () => {
    render(<Chapter><Challenge source={challenge} /></Chapter>);
    expect(getCardContent("challenge:loc-ch")).toMatchObject({
      kind: "challenge",
      source: challenge,
      href: "/learn/01-foundations#the-qubit",
      chapter: "The qubit",
    });
  });

  it("escapes a heading id that is not plain ASCII", () => {
    render(<Chapter slug="medición" title="Medición"><ReviewCard source={card} /></Chapter>);
    expect(getCardContent("loc-1")!.href).toBe("/learn/01-foundations#medici%C3%B3n");
  });

  it("is not recorded outside a chapter", () => {
    render(<ReviewCard source={card} />);
    const stored = getCardContent("loc-1")!;
    expect(stored.href).toBeUndefined();
    expect(stored.chapter).toBeUndefined();
  });

  it("is not recorded on a page that is not a lesson", () => {
    window.history.replaceState(null, "", "/e2e-fixtures/widgets");
    render(<Chapter><ReviewCard source={card} /></Chapter>);
    expect(getCardContent("loc-1")!.href).toBeUndefined();
  });

  it("is not recorded on the review surface, even inside a chapter", () => {
    render(<Chapter><Challenge source={challenge} surface="review" /></Chapter>);
    expect(getCardContent("challenge:loc-ch")!.href).toBeUndefined();
  });

  it("is, for a quiz question, the chapter that teaches it and not the one the quiz sits in", () => {
    const quiz = JSON.stringify({ questions: [quizQuestion("loc-quiz", { review: "00-prereqs#the-born-rule" })] });
    render(
      <Chapter slug="check-yourself" title="Check yourself">
        <Quiz source={quiz} reviews={{ "loc-quiz": { href: "/learn/00-prereqs#the-born-rule", chapter: "The Born rule" } }} />
      </Chapter>,
    );
    expect(getCardContent("quiz:loc-quiz")).toMatchObject({
      href: "/learn/00-prereqs#the-born-rule",
      chapter: "The Born rule",
    });
  });

  it("follows the lesson when it is opened again in another language", () => {
    const first = render(<Chapter slug="entanglement" title="Entanglement"><ReviewCard source={card} /></Chapter>);
    first.unmount();
    render(<Chapter slug="entrelazamiento" title="Entrelazamiento"><ReviewCard source={card} /></Chapter>);
    expect(getCardContent("loc-1")).toMatchObject({
      href: "/learn/01-foundations#entrelazamiento",
      chapter: "Entrelazamiento",
    });
  });
});

describe("setCardContent and the location", () => {
  const first = { prompt: "p", answer: "a", href: "/learn/01-foundations#the-qubit", chapter: "The qubit" };

  it("a later write without a location keeps the stored one (the /review re-cache)", () => {
    setCardContent("k-1", first);
    setCardContent("k-1", { prompt: "p2", answer: "a2", kind: "challenge", source: "{}" });
    expect(getCardContent("k-1")).toEqual({
      prompt: "p2",
      answer: "a2",
      kind: "challenge",
      source: "{}",
      href: first.href,
      chapter: first.chapter,
    });
  });

  // Changed on purpose: the first location used to be kept for good, which
  // left a card with an English title under the Spanish interface and a link
  // to a heading the Spanish lesson does not have.
  it("a later write with another valid location replaces it", () => {
    setCardContent("k-1", first);
    setCardContent("k-1", { prompt: "p", answer: "a", href: "/learn/03-algorithms#grover", chapter: "Grover" });
    expect(getCardContent("k-1")).toMatchObject({ href: "/learn/03-algorithms#grover", chapter: "Grover" });
  });

  it("a replacing write without a title drops the old title with the old address", () => {
    setCardContent("k-1", first);
    setCardContent("k-1", { prompt: "p", answer: "a", href: "/learn/03-algorithms#grover" });
    const stored = getCardContent("k-1")!;
    expect(stored.href).toBe("/learn/03-algorithms#grover");
    expect(stored.chapter).toBeUndefined();
  });

  it("a later write with an address that is not a lesson path keeps the stored one", () => {
    setCardContent("k-1", first);
    setCardContent("k-1", { prompt: "p", answer: "a", href: "/pricing", chapter: "Pricing" });
    expect(getCardContent("k-1")).toMatchObject({ href: first.href, chapter: first.chapter });
  });

  it("a card stored before locations existed takes the first true one", () => {
    localStorage.setItem("qc:card-content:k-2", JSON.stringify({ prompt: "p", answer: "a" }));
    setCardContent("k-2", first);
    expect(getCardContent("k-2")).toMatchObject({ href: first.href, chapter: first.chapter });
  });

  it("does not store an address that is not a lesson path", () => {
    setCardContent("k-3", { prompt: "p", answer: "a", href: "https://example.com/learn/x", chapter: "X" });
    expect(getCardContent("k-3")).toEqual({ prompt: "p", answer: "a" });
    // And a bad stored one does not block a true one.
    localStorage.setItem("qc:card-content:k-4", JSON.stringify({ prompt: "p", answer: "a", href: "//evil.example" }));
    setCardContent("k-4", first);
    expect(getCardContent("k-4")!.href).toBe(first.href);
  });

  it("lessonHref accepts only a path under /learn/", () => {
    expect(lessonHref("/learn/01-foundations#x")).toBe("/learn/01-foundations#x");
    expect(lessonHref("/learn/01-foundations/")).toBe("/learn/01-foundations/");
    for (const bad of ["/learn/", "/learn//evil.example", "/learn/\\evil", "/learnx/a", "learn/a", "//learn/a", "https://a/learn/b", "javascript:1", "", null, undefined, 3, {}]) {
      expect(lessonHref(bad)).toBeNull();
    }
  });

  it("lessonHref refuses an address a browser would resolve out of /learn/", () => {
    for (const bad of [
      "/learn/x/../../../pricing",
      "/learn/../pricing",
      "/learn/..//example.com/x",
      "/learn/./x",
      "/learn/x/..",
      "/learn/x/%2e%2e/%2E%2E/pricing",
      "/learn/x/.%2e/y",
      "/learn/\t/example.com",
      "/learn/x\n/y",
      "/learn/x y",
      "/learn/x\u0000",
    ]) {
      expect(lessonHref(bad)).toBeNull();
    }
  });
});
