import type { Element, ElementContent, Root } from "hast";
import type { Locale } from "@/i18n/types";
import { lessonHref, linkedSection, sectionForDirName, sectionName } from "./lesson-links";

/**
 * Names the sections a guide refers to.
 *
 * Guides are written to read on GitHub, where a section IS its folder, so
 * they point at each other by folder name: `01-foundations` as inline code,
 * or `[00-prereqs](../00-prereqs/GUIDE.md)`. On the site that folder number
 * disagrees with the sidebar, which numbers sections by position (Foundations
 * is the third row, labelled 02), and the code spans were not links at all.
 *
 * This step does two things, in the reader's language:
 *
 * - A link to another section's guide whose text is just the folder name gets
 *   the section's name as its text. A link the author gave words of their own
 *   ("the previous lesson") keeps them.
 * - An inline code span that is exactly a section's folder name becomes a
 *   link to that lesson, named the same way. A mention of the lesson the
 *   reader is already in becomes its name, unlinked.
 *
 * Code inside a fenced block (`pre > code`) is never touched, and neither is
 * a longer path (`06-hybrid-jobs/scripts/`), which names a folder and means it.
 */
export function rehypeLessonLinks(options: { locale?: Locale; dirName?: string } = {}) {
  const { locale = "en", dirName: current } = options;
  const nameOf = (section: { slug: string; title: string }) => sectionName(section.slug, section.title, locale);

  return (tree: Root) => {
    const walk = (parent: Root | Element) => {
      parent.children.forEach((child, i) => {
        if (child.type !== "element") return;
        if (child.tagName === "pre") return;
        if (child.tagName === "a") {
          const href = typeof child.properties?.href === "string" ? child.properties.href : undefined;
          const section = linkedSection(href);
          if (!section) return;
          child.properties = { ...child.properties, href: lessonHref(href) };
          if (text(child).trim() === section.dirName) {
            child.children = [{ type: "text", value: nameOf(section) }];
          }
          return;
        }
        if (child.tagName === "code") {
          const section = sectionForDirName(text(child));
          if (!section) return;
          const name: ElementContent = { type: "text", value: nameOf(section) };
          parent.children[i] =
            section.dirName === current
              ? name
              : {
                  type: "element",
                  tagName: "a",
                  properties: { href: `/learn/${section.slug}` },
                  children: [name],
                };
          return;
        }
        walk(child);
      });
    };
    walk(tree);
  };
}

function text(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(text).join("");
  return "";
}
