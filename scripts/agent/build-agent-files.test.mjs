// Dependency-free: run by CI's `find scripts -name '*.test.mjs'` with no node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkUrls,
  documentId,
  expandEntry,
  htmlFileFor,
  markdownFileFor,
  pathOf,
  sectionLines,
  served,
  siteUrlsIn,
  spanishPath,
} from './build-agent-files.mjs';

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

test('a page, a file and a directory are served; a missing file is not', () => {
  const out = fixture(['index.html', 'pricing.html', 'llms.txt', 'schemas/site.v1.schema.json']);
  try {
    assert.equal(served(out, '/'), true);
    assert.equal(served(out, '/pricing'), true);
    assert.equal(served(out, '/llms.txt'), true);
    assert.equal(served(out, '/schemas/'), true);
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
