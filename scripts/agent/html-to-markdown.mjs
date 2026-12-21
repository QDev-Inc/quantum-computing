// A page's <main> as markdown, for the agent copies build-agent-files.mjs writes beside each exported page.
//
// Adapted from qdev-home's scripts/blog/site-index.mjs: the page's own HTML is converted, so its text is never
// retyped. Controls and decoration are left out: nav, buttons, forms, dialogs, drawings, and anything hidden from
// the page or from assistive technology, plus anything marked [data-agent-skip]. KaTeX is written back as $tex$
// (or $$tex$$ for display math) from its TeX annotation, and its visual duplicate is dropped.
//
// parse5 is web's dependency; it is resolved from web/package.json so this file can live beside the other
// build scripts.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
const { parse } = createRequire(join(WEB, 'package.json'))('parse5');

const SKIPPED = new Set(['script', 'style', 'template', 'svg', 'button', 'dialog', 'form', 'input', 'select', 'textarea', 'label', 'canvas', 'nav', 'img', 'noscript', 'iframe']);
const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'ul']);

export const attr = (node, name) => node.attrs?.find((a) => a.name === name)?.value;
const classes = (node) => (attr(node, 'class') ?? '').split(/\s+/);

export function isSkipped(node) {
  if (!node.tagName) return false;
  if (SKIPPED.has(node.tagName)) return true;
  const hidden = attr(node, 'hidden');
  // hidden="until-found" is text the browser's find-in-page reveals; it is content.
  if (hidden !== undefined && hidden !== 'until-found') return true;
  if (attr(node, 'aria-hidden') === 'true') return true;
  if (attr(node, 'data-agent-skip') !== undefined) return true;
  return classes(node).includes('katex-html');
}

export function find(node, test) {
  if (test(node)) return node;
  for (const child of node.childNodes ?? []) {
    const hit = find(child, test);
    if (hit) return hit;
  }
  return null;
}

const textContent = (node) => (node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(textContent).join(''));

/** The TeX source of a .katex element, from its MathML annotation. */
function tex(node) {
  const ann = find(node, (n) => n.tagName === 'annotation' && attr(n, 'encoding') === 'application/x-tex');
  return ann ? textContent(ann).trim() : null;
}

const escapeText = (text) => text.replace(/[\\`*_[\]<>]/g, (ch) => `\\${ch}`);
const escapeLineStart = (line) => line.replace(/^(#{1,6}\s|>|[-+]\s|\d+[.)]\s)/, (m) => `\\${m}`);

/**
 * Append one child's inline text to a run. Two ELEMENT siblings that meet with no whitespace between them are
 * separate boxes on the page (flex and grid children, chips, adjacent links: "Powered by" then "Amazon Braket"),
 * so a space goes between them, or the words run together. A text node beside an element is joined as written:
 * "H<sub>2</sub>" and "<span>free</span>." stay whole.
 */
function appendInline(run, piece, isElement, prevWasElement) {
  if (isElement && prevWasElement && run && piece && /\S$/.test(run) && /^\S/.test(piece)) return `${run} ${piece}`;
  return run + piece;
}

/** The inline text of a node's children, joined by appendInline. */
function inlineChildren(node, base) {
  let out = '';
  let prevElement = false;
  for (const child of node.childNodes ?? []) {
    if (child.nodeName === '#comment') continue;
    const piece = inline(child, base);
    const isElement = Boolean(child.tagName);
    if (isElement && !piece) continue;
    out = appendInline(out, piece, isElement, prevElement);
    prevElement = isElement;
  }
  return out;
}

function inline(node, base) {
  if (node.nodeName === '#text') return escapeText(node.value.replace(/\s+/g, ' '));
  if (!node.tagName || isSkipped(node)) return '';
  if (classes(node).includes('katex')) {
    const source = tex(node);
    return source === null ? '' : `$${source}$`;
  }
  if (node.tagName === 'br') return '\n';
  const inner = inlineChildren(node, base);
  const text = inner.trim();
  if (!text) return inner;
  const pad = (wrapped) => `${/^\s/.test(inner) ? ' ' : ''}${wrapped}${/\s$/.test(inner) ? ' ' : ''}`;
  if (node.tagName === 'a') {
    const href = attr(node, 'href');
    if (!href || /^\s*javascript:/i.test(href)) return inner;
    const url = URL.canParse(href) ? href : new URL(href, base).href;
    return pad(`[${text}](${url.replace(/[()\s]/g, encodeURIComponent)})`);
  }
  if (node.tagName === 'strong' || node.tagName === 'b') return pad(`**${text}**`);
  if (node.tagName === 'em' || node.tagName === 'i') return pad(`*${text}*`);
  if (node.tagName === 'code' || node.tagName === 'kbd') return pad(`\`${text.replace(/\\([\\`*_[\]<>])/g, '$1')}\``);
  return inner;
}

const tidy = (text) => text.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n');
const indent = (text, by) => text.split('\n').map((line, i) => (i === 0 || !line ? line : `${by}${line}`)).join('\n');
const inlineOf = (node, base) => tidy(inlineChildren(node, base)).replace(/\n/g, ' ');

// The node's content as markdown blocks. Text and inline elements that sit directly in a container, between its
// blocks, become a paragraph of their own.
export function blocks(node, base) {
  const out = [];
  let run = '';
  let prevElement = false;
  const flush = () => {
    const text = tidy(run);
    if (text) out.push(escapeLineStart(text));
    run = '';
    prevElement = false;
  };
  for (const child of node.childNodes ?? []) {
    if (child.nodeName === '#text') {
      run = appendInline(run, inline(child, base), false, prevElement);
      prevElement = false;
      continue;
    }
    if (!child.tagName || isSkipped(child)) continue;
    const display = classes(child).includes('katex-display');
    if (!display && !BLOCKS.has(child.tagName)) {
      const piece = inline(child, base);
      if (!piece) continue;
      run = appendInline(run, piece, true, prevElement);
      prevElement = true;
      continue;
    }
    flush();
    out.push(...block(child, base));
  }
  flush();
  return out;
}

function table(node, base) {
  const rows = [];
  const walk = (n) => {
    if (n.tagName === 'tr') {
      const cells = (n.childNodes ?? []).filter((c) => c.tagName === 'td' || c.tagName === 'th');
      rows.push({ head: cells.every((c) => c.tagName === 'th'), cells: cells.map((c) => inlineOf(c, base).replace(/\|/g, '\\|')) });
      return;
    }
    if (isSkipped(n)) return;
    for (const c of n.childNodes ?? []) walk(c);
  };
  walk(node);
  if (!rows.length) return [];
  const width = Math.max(...rows.map((r) => r.cells.length));
  const line = (cells) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  const [first, ...rest] = rows[0].head ? rows : [{ cells: Array(width).fill('') }, ...rows];
  const caption = find(node, (n) => n.tagName === 'caption');
  return [
    ...(caption ? [inlineOf(caption, base)] : []),
    [line(first.cells), line(Array(width).fill('---')), ...rest.map((r) => line(r.cells))].join('\n'),
  ];
}

function block(node, base) {
  const tag = node.tagName;
  if (classes(node).includes('katex-display')) {
    const source = tex(node);
    return source === null ? [] : [`$$\n${source}\n$$`];
  }
  if (/^h[1-6]$/.test(tag)) {
    const text = inlineOf(node, base);
    return text ? [`${'#'.repeat(Number(tag[1]))} ${text}`] : [];
  }
  if (tag === 'hr') return ['---'];
  if (tag === 'pre') {
    const text = textContent(node).replace(/\n+$/, '');
    return text.trim() ? [`\`\`\`\n${text}\n\`\`\``] : [];
  }
  if (tag === 'table') return table(node, base);
  if (tag === 'ul' || tag === 'ol') {
    const items = (node.childNodes ?? []).filter((child) => child.tagName === 'li' && !isSkipped(child));
    const lines = items
      .map((item, i) => {
        const marker = tag === 'ol' ? `${i + 1}. ` : '- ';
        // A nested list sits tight under its item's text; other blocks in an item are paragraphs.
        const body = blocks(item, base).reduce((acc, b) => (acc ? `${acc}${/^(- |\d+\. )/.test(b) ? '\n' : '\n\n'}${b}` : b), '');
        return body ? `${marker}${indent(body, ' '.repeat(marker.length))}` : '';
      })
      .filter(Boolean);
    return lines.length ? [lines.join('\n')] : [];
  }
  if (tag === 'dt' || tag === 'summary') {
    const text = inlineOf(node, base);
    return text ? [`**${text}**`] : [];
  }
  if (tag === 'blockquote') return blocks(node, base).map((text) => text.split('\n').map((line) => `> ${line}`).join('\n'));
  return blocks(node, base);
}

const metaContent = (doc, name) => {
  const node = find(doc, (n) => n.tagName === 'meta' && attr(n, 'name') === name);
  return node ? (attr(node, 'content') ?? '') : '';
};

/**
 * An exported page as a document: its title and description from its head, and its <main> as markdown,
 * with "Canonical: <url>" after the page's own heading.
 */
export function pageDocument(html, url) {
  const doc = parse(html);
  const titleNode = find(doc, (n) => n.tagName === 'title');
  const title = (titleNode ? textContent(titleNode) : '').trim();
  if (!title) throw new Error(`${url} has no <title>`);
  const description = metaContent(doc, 'description').trim();
  const lang = attr(find(doc, (n) => n.tagName === 'html') ?? {}, 'lang') ?? 'en';
  const main = find(doc, (n) => n.tagName === 'main');
  if (!main) throw new Error(`${url} has no <main>`);
  const body = blocks(main, url);
  if (!body.length) throw new Error(`${url} has no text in <main>`);
  const canonical = `Canonical: ${url}`;
  const at = body.findIndex((text) => text.startsWith('# '));
  const parts = at >= 0 ? [...body.slice(0, at + 1), canonical, ...body.slice(at + 1)] : [`# ${escapeText(title)}`, canonical, ...body];
  return { title, description, lang, text: `${parts.join('\n\n')}\n` };
}

/** Every href and src in a page's HTML, as written. */
export function linksIn(html) {
  const out = [];
  const walk = (n) => {
    for (const name of ['href', 'src']) {
      const v = attr(n, name);
      if (v) out.push(v);
    }
    for (const c of n.childNodes ?? []) walk(c);
    if (n.content) walk(n.content);
  };
  walk(parse(html));
  return out;
}
