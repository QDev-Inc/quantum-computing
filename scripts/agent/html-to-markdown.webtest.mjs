// Needs parse5 (web's dependency): run as `npm run test:agent-scripts` from web/. The .webtest suffix keeps it
// out of CI's dependency-free `find scripts -name '*.test.mjs'`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageDocument, linksIn } from './html-to-markdown.mjs';

const page = (main, head = '<title>Page</title><meta name="description" content="About it.">') =>
  `<!DOCTYPE html><html lang="es"><head>${head}</head><body><nav>Menu</nav><main>${main}</main><footer>Foot</footer></body></html>`;

const KATEX = (tex, display) => {
  const inner = `<span class="katex"><span class="katex-mathml"><math><semantics><mrow></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">VISUAL</span></span>`;
  return display ? `<span class="katex-display">${inner}</span>` : inner;
};

test('title, description, language and canonical line', () => {
  const doc = pageDocument(page('<h1>Hello</h1><p>Body.</p>'), 'https://learn.quantumdev.io/x');
  assert.equal(doc.title, 'Page');
  assert.equal(doc.description, 'About it.');
  assert.equal(doc.lang, 'es');
  assert.equal(doc.text, '# Hello\n\nCanonical: https://learn.quantumdev.io/x\n\nBody.\n');
});

test('KaTeX becomes $tex$ and $$tex$$, without the visual copy', () => {
  const doc = pageDocument(page(`<h1>M</h1><p>A state ${KATEX('\\ket{0}')} here.</p>${KATEX('a^2+b^2=1', true)}`), 'https://x.test/');
  assert.match(doc.text, /A state \$\\ket\{0\}\$ here\./);
  assert.match(doc.text, /\$\$\na\^2\+b\^2=1\n\$\$/);
  assert.doesNotMatch(doc.text, /VISUAL/);
});

test('hidden, aria-hidden, data-agent-skip, controls and nav are left out; until-found is kept', () => {
  const doc = pageDocument(
    page(
      '<h1>T</h1><p hidden>gone1</p><div aria-hidden="true">gone2</div><div data-agent-skip>gone3</div><button>gone4</button><form><p>gone5</p></form><div hidden="until-found">kept</div>',
    ),
    'https://x.test/',
  );
  for (const gone of ['gone1', 'gone2', 'gone3', 'gone4', 'gone5', 'Menu', 'Foot']) assert.doesNotMatch(doc.text, new RegExp(gone));
  assert.match(doc.text, /kept/);
});

test('nested lists keep their structure and links become absolute', () => {
  const doc = pageDocument(
    page('<h1>L</h1><ul><li>One<ul><li>One.a <a href="/glossary/qubit">qubit</a></li></ul></li><li>Two</li></ul><ol><li>First</li><li>Second</li></ol>'),
    'https://learn.quantumdev.io/page',
  );
  assert.match(doc.text, /- One\n {2}- One\.a \[qubit\]\(https:\/\/learn\.quantumdev\.io\/glossary\/qubit\)\n- Two/);
  assert.match(doc.text, /1\. First\n2\. Second/);
});

test('a table becomes a markdown table', () => {
  const doc = pageDocument(
    page('<h1>T</h1><table><thead><tr><th>Plan</th><th>Price</th></tr></thead><tbody><tr><td>Free</td><td>$0 | always</td></tr></tbody></table>'),
    'https://x.test/',
  );
  assert.match(doc.text, /\| Plan \| Price \|\n\| --- \| --- \|\n\| Free \| \$0 \\\| always \|/);
});

test('code blocks keep their text', () => {
  const doc = pageDocument(page('<h1>C</h1><pre><code>H 0\nCNOT 0 1\n</code></pre>'), 'https://x.test/');
  assert.match(doc.text, /```\nH 0\nCNOT 0 1\n```/);
});

test('a page with no main fails', () => {
  assert.throws(() => pageDocument('<html><head><title>x</title></head><body><p>no</p></body></html>', 'https://x.test/'), /no <main>/);
});

test('linksIn lists every href and src', () => {
  assert.deepEqual(linksIn('<a href="/a">a</a><img src="/b.png"><link href="/c.css">'), ['/a', '/b.png', '/c.css']);
});

test('adjacent inline boxes keep a space between them; text beside an element is joined as written', () => {
  const doc = pageDocument(
    page(
      '<h1>S</h1><div><span>Powered by</span><span>Amazon Braket</span><span>PennyLane</span></div>' +
        '<p><span>1 credit = $0.01</span><span>Top up from $5</span></p>' +
        '<p><span>$19</span><span>/ month</span></p>' +
        '<div><a href="/learn">Start the first lesson</a><a href="/curriculum">Explore the curriculum</a></div>' +
        '<p>The learning is <span>free</span>. H<sub>2</sub> and <strong>bold</strong>.</p>',
    ),
    'https://learn.quantumdev.io/',
  );
  assert.match(doc.text, /Powered by Amazon Braket PennyLane/);
  assert.match(doc.text, /1 credit = \$0\.01 Top up from \$5/);
  assert.match(doc.text, /\$19 \/ month/);
  assert.match(doc.text, /\[Start the first lesson\]\(https:\/\/learn\.quantumdev\.io\/learn\) \[Explore the curriculum\]/);
  assert.match(doc.text, /The learning is free\. H2 and \*\*bold\*\*\./);
});
