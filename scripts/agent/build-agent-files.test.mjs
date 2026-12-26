// Dependency-free: run by CI's `find scripts -name '*.test.mjs'` with no node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkUrls,
  documentId,
  expandEntry,
  htmlFileFor,
  lessonDescription,
  markdownFileFor,
  noteFor,
  pathOf,
  sectionLines,
  served,
  siteUrlsIn,
  spanishPath,
  withNote,
} from './build-agent-files.mjs';
import { isSalesOpen, isTutorMetered } from '../lib/site-switches.mjs';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'agent-out-'));
  for (const f of files) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), 'x');
  }
  return dir;
}

test('page paths map to their exported HTML and their markdown copies', () => {
  assert.equal(htmlFileFor('/'), 'index.html');
  assert.equal(htmlFileFor('/es'), 'es.html');
  assert.equal(htmlFileFor('/glossary/qubit'), 'glossary/qubit.html');
  assert.equal(markdownFileFor('/'), 'index.md');
  assert.equal(markdownFileFor('/es'), 'es/index.md');
  assert.equal(markdownFileFor('/pricing'), 'pricing/index.md');
  assert.equal(spanishPath('/'), '/es');
  assert.equal(spanishPath('/glossary/qubit'), '/es/glossary/qubit');
});

test('document ids follow the site.json convention', () => {
  assert.equal(documentId('page', '/pricing', 'en'), 'page:/pricing');
  assert.equal(documentId('page', '/pricing', 'es'), 'page:/es/pricing');
  assert.equal(documentId('term', '/glossary/qubit', 'es'), 'term:qubit:es');
  assert.equal(documentId('lesson', '/learn/01-foundations', 'en'), 'lesson:01-foundations:en');
  assert.equal(documentId('tool', '/review', 'en'), 'tool:/review');
});

test('URLs reduce to the path they name', () => {
  assert.equal(pathOf('https://learn.quantumdev.io'), '/');
  assert.equal(pathOf('https://learn.quantumdev.io/agents#playground'), '/agents');
  assert.equal(pathOf('/lab/lab/index.html?path=a.ipynb'), '/lab/lab/index.html');
  assert.deepEqual(
    siteUrlsIn('see https://learn.quantumdev.io/llms.txt. and (https://learn.quantumdev.io/a) "https://learn.quantumdev.io/b"'),
    ['https://learn.quantumdev.io/llms.txt', 'https://learn.quantumdev.io/a', 'https://learn.quantumdev.io/b'],
  );
});

test('a page, a file and a folder with an index are served; a bare folder and a missing file are not', () => {
  const out = fixture(['index.html', 'pricing.html', 'llms.txt', 'schemas/site.v1.schema.json', 'learn/index.html', 'docs.html']);
  try {
    assert.equal(served(out, '/'), true);
    assert.equal(served(out, '/pricing'), true);
    assert.equal(served(out, '/llms.txt'), true);
    assert.equal(served(out, '/schemas/site.v1.schema.json'), true);
    assert.equal(served(out, '/learn/'), true);
    assert.equal(served(out, '/docs/'), true);
    // A static host lists no directories: /schemas/ holds files but no index, so it is a 404.
    assert.equal(served(out, '/schemas/'), false);
    assert.equal(served(out, '/site.json'), false);
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('the URL check fails on a missing file and passes once it exists', () => {
  const named = [
    { url: 'https://learn.quantumdev.io/site.json', from: 'llms.txt' },
    { url: 'https://learn.quantumdev.io/pricing', from: 'llms.txt' },
  ];
  const out = fixture(['pricing.html']);
  try {
    assert.deepEqual(checkUrls(out, named).missing, [named[0]]);
    writeFileSync(join(out, 'site.json'), '{}');
    assert.deepEqual(checkUrls(out, named).missing, []);
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('lab URLs are set aside when the export has no lab, and checked when it does', () => {
  const named = [{ url: 'https://learn.quantumdev.io/lab/files/x.ipynb', from: 'curriculum.json' }];
  const out = fixture(['index.html']);
  try {
    let r = checkUrls(out, named);
    assert.equal(r.labUnchecked.length, 1);
    assert.equal(r.missing.length, 0);
    mkdirSync(join(out, 'lab'));
    r = checkUrls(out, named);
    assert.equal(r.missing.length, 1);
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('a /* entry expands to every exported page under it, with Spanish twins', () => {
  const out = fixture(['glossary/qubit.html', 'glossary/ansatz.html', 'glossary/qubit/index.md']);
  try {
    assert.deepEqual(
      expandEntry(out, { path: '/glossary/*', es: true }).map((c) => c.path),
      ['/glossary/ansatz', '/es/glossary/ansatz', '/glossary/qubit', '/es/glossary/qubit'],
    );
    assert.deepEqual(expandEntry(out, { path: '/founding-ten', es: false }).map((c) => c.path), ['/founding-ten']);
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('sectionLines reads the lines under a heading', () => {
  const md = '# T\n\n## A\n\n- one\n- two\n\n## B\n\n- three\n';
  assert.deepEqual(sectionLines(md, 'A'), ['- one', '- two']);
  assert.deepEqual(sectionLines(md, 'C'), []);
});

test('a lesson description skips the header paragraph in either language', () => {
  const es = '# Fundamentos\n\nDirección canónica: https://learn.quantumdev.io/learn/01-foundations\nIdioma: es\nOtro idioma: https://learn.quantumdev.io/learn/01-foundations/index.md\nLas páginas se muestran en inglés.\n\n## Primero\n\nEn los prerrequisitos aprendiste a describir un cúbit.\n';
  const en = '# Foundations\n\nCanonical: https://learn.quantumdev.io/learn/01-foundations\nLanguage: en\nOther language: x\n\nIn the prerequisites you learned.\n';
  assert.equal(lessonDescription(es), 'En los prerrequisitos aprendiste a describir un cúbit.');
  assert.equal(lessonDescription(en), 'In the prerequisites you learned.');
});

test("the pricing note changes on exactly the settings that open the tutor and the store", () => {
  const pages = JSON.parse(readFileSync(new URL('../../web/src/lib/agent/pages.json', import.meta.url), 'utf8')).pages;
  const entry = pages.find((p) => p.path === '/pricing');
  const signIn = {
    NEXT_PUBLIC_COGNITO_USER_POOL_ID: 'us-east-2_Pool',
    NEXT_PUBLIC_COGNITO_CLIENT_ID: 'client',
    NEXT_PUBLIC_COGNITO_DOMAIN: 'auth.example.com',
    NEXT_PUBLIC_AWS_REGION: 'us-east-2',
  };
  const tutor = { ...signIn, NEXT_PUBLIC_TUTOR_URL: 'https://t.example/', NEXT_PUBLIC_TUTOR_METERED: '1' };
  const store = { ...signIn, NEXT_PUBLIC_BILLING_URL: 'https://b.example/', NEXT_PUBLIC_SALES_OPEN: '1' };
  const says = { metered: 'The AI tutor is open', open: 'can be bought. For agents' };
  assert.equal(noteFor(entry, {}), entry.note);
  // The site needs every one of these before it opens a store or shows a tutor, and
  // the note asks the same questions (scripts/lib/site-switches.mjs).
  for (const base of [tutor, store, { ...tutor, ...store }]) {
    for (const off of [undefined, ...Object.keys(base)]) {
      const env = off ? { ...base, [off]: '' } : base;
      const { en } = noteFor(entry, env);
      assert.equal(en.includes(says.open), isSalesOpen(env), `store, without ${off}`);
      assert.equal(en.includes(says.metered), isTutorMetered(env) && !isSalesOpen(env), `tutor, without ${off}`);
    }
  }
  // A page with one note keeps it.
  assert.equal(noteFor({ note: 'plain' }, { ...tutor, ...store }), 'plain');
  assert.equal(noteFor({}, {}), undefined);
});

test('a page note goes under the canonical line, in the copy\'s language', () => {
  const text = '# Pricing\n\nCanonical: https://learn.quantumdev.io/es/pricing\n\nFree to learn.\n';
  const note = { en: 'Not on sale.', es: 'No está a la venta.' };
  assert.equal(withNote(text, note, 'es'), '# Pricing\n\nCanonical: https://learn.quantumdev.io/es/pricing\n\nNo está a la venta.\n\nFree to learn.\n');
  assert.equal(withNote(text, undefined, 'en'), text);
  assert.throws(() => withNote('# T\n\nbody\n', note, 'en'), /Canonical/);
});

test('a page note follows the settings of the build', () => {
  const entry = {
    note: { en: 'off' },
    noteWhen: [
      { if: ['SALES=1'], en: 'open' },
      { if: ['BILLING', 'OTHER'], en: 'closed' },
    ],
  };
  assert.equal(noteFor(entry, {}).en, 'off');
  assert.equal(noteFor(entry, { SALES: '0', BILLING: '' }).en, 'off');
  assert.equal(noteFor(entry, { OTHER: 'x' }).en, 'closed');
  assert.equal(noteFor(entry, { SALES: '1', BILLING: 'x' }).en, 'open');
  assert.equal(noteFor({}, { SALES: '1' }), undefined);

  const both = { note: { en: 'off' }, noteWhen: [{ all: ['SALES=1', 'BILLING'], en: 'open' }] };
  assert.equal(noteFor(both, { SALES: '1' }).en, 'off');
  assert.equal(noteFor(both, { BILLING: 'x' }).en, 'off');
  assert.equal(noteFor(both, { SALES: '1', BILLING: 'x' }).en, 'open');
});

test('the price list says what can be bought only where the store is really open', () => {
  const { pages } = JSON.parse(readFileSync(new URL('../../web/src/lib/agent/pages.json', import.meta.url), 'utf8'));
  const pricing = pages.find((p) => p.path === '/pricing');
  const note = (env) => noteFor(pricing, env).en;
  // The settings isSalesOpen() needs: the switch, the billing address and the four of sign-in.
  const billing = {
    NEXT_PUBLIC_BILLING_URL: 'https://billing.example',
    NEXT_PUBLIC_COGNITO_USER_POOL_ID: 'pool',
    NEXT_PUBLIC_COGNITO_CLIENT_ID: 'client',
    NEXT_PUBLIC_COGNITO_DOMAIN: 'auth.example',
    NEXT_PUBLIC_AWS_REGION: 'us-east-2',
  };
  const open = { ...billing, NEXT_PUBLIC_SALES_OPEN: '1' };
  assert.match(note({}), /^Not on sale\. Billing has not launched/);
  assert.match(note(billing), /^Not on sale\. The store is closed/);
  assert.match(note(open), /can be bought/);
  for (const missing of Object.keys(billing)) {
    assert.match(note({ ...open, [missing]: '' }), /^Not on sale\. Billing has not launched/, `without ${missing}`);
  }
  for (const p of pages) for (const n of p.noteWhen ?? []) {
    assert.ok(n.en && n.es && (n.if ?? n.all)?.length && !(n.if && n.all), p.path);
  }
});
