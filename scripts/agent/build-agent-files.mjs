#!/usr/bin/env node
// After `next build` and set-es-lang.mjs: the agent files that need the exported HTML.
//
//   (a) a markdown copy of each page web/src/lib/agent/pages.json marks "html": out/<path>/index.md
//       (the home page is out/index.md, the Spanish home out/es/index.md);
//   (b) out/site.json, every public page with its markdown, in qdev-home's shape;
//   (c) site.json and the curriculum files validated against the committed schemas;
//   (d) every learn.quantumdev.io URL in llms.txt, robots.txt, site.json, the curriculum files and the /agents
//       pages checked against out/ (rule R1 in docs/agent-access.md).
//
// It FAILS the build on any miss, like set-es-lang.mjs. /lab/** is checked only when out/lab exists;
// AGENT_REQUIRE_LAB=1 (amplify.yml) makes a missing lab fatal, so a local build without it warns.
//
// The functions this file exports need nothing outside Node (build-agent-files.test.mjs runs them with no
// node_modules). parse5 and ajv are web's dependencies and load only inside run().
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', 'web');
export const ORIGIN = 'https://learn.quantumdev.io';
export const SITE_NAME = 'Quantum Learner';

/** The exported HTML file of a page path: "/" is index.html, "/es" es.html, "/pricing" pricing.html. */
export function htmlFileFor(path) {
  return path === '/' ? 'index.html' : `${path.slice(1)}.html`;
}

/** The markdown copy of a page path: "/" is index.md, "/pricing" pricing/index.md. */
export function markdownFileFor(path) {
  return path === '/' ? 'index.md' : `${path.slice(1)}/index.md`;
}

/** The Spanish twin of an English path: "/" is "/es", "/pricing" "/es/pricing". */
export const spanishPath = (path) => (path === '/' ? '/es' : `/es${path}`);

/** Every learn.quantumdev.io URL in a text. */
export function siteUrlsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/https:\/\/learn\.quantumdev\.io[^\s"'<>)`\]\\]*/g)) out.add(m[0].replace(/[.,;:]+$/, ''));
  return [...out];
}

/** A URL or site path reduced to the path it names in out/: no origin, query or fragment. */
export function pathOf(urlOrPath) {
  const p = urlOrPath.startsWith(ORIGIN) ? urlOrPath.slice(ORIGIN.length) : urlOrPath;
  const cut = p.search(/[?#]/);
  const path = decodeURI(cut === -1 ? p : p.slice(0, cut));
  return path || '/';
}

/**
 * Whether out/ serves a path, the way Amplify serves the export: a file, a page exported as <path>.html, or for a
 * trailing slash <path>/index.html or <path-without-slash>.html. A bare directory is NOT served: a static host
 * lists no directories, so /schemas/ with only schema files inside answers 404.
 */
export function served(outDir, path) {
  if (path === '/') return existsSync(join(outDir, 'index.html'));
  const rel = path.slice(1);
  if (path.endsWith('/')) return existsSync(join(outDir, rel, 'index.html')) || existsSync(join(outDir, `${rel.slice(0, -1)}.html`));
  const file = join(outDir, rel);
  if (existsSync(file) && statSync(file).isFile()) return true;
  return existsSync(`${file}.html`);
}

/**
 * Check named URLs against out/. Returns the misses, the /lab paths not checked because out/lab is absent,
 * and the count checked.
 */
export function checkUrls(outDir, named) {
  const hasLab = existsSync(join(outDir, 'lab'));
  const missing = [];
  const labUnchecked = [];
  let checked = 0;
  for (const { url, from } of named) {
    const path = pathOf(url);
    if (path.startsWith('/lab/') && !hasLab) {
      labUnchecked.push({ url, from });
      continue;
    }
    checked += 1;
    if (!served(outDir, path)) missing.push({ url, from });
  }
  return { missing, labUnchecked, checked };
}

/** The page paths a pages.json entry covers in out/, English first. "/x/*" expands to every exported /x/<name>.html. */
export function expandEntry(outDir, entry) {
  let english = [entry.path];
  if (entry.path.endsWith('/*')) {
    const dir = join(outDir, entry.path.slice(1, -2));
    english = existsSync(dir)
      ? readdirSync(dir).filter((f) => f.endsWith('.html')).sort().map((f) => `${entry.path.slice(0, -2)}/${f.slice(0, -5)}`)
      : [];
  }
  return english.flatMap((p) => (entry.es ? [{ path: p, lang: 'en', en: p }, { path: spanishPath(p), lang: 'es', en: p }] : [{ path: p, lang: 'en', en: p }]));
}

/** A site.json document id: "page:/pricing", "term:qubit:es", "lesson:01-foundations:en", "tool:/review". */
export function documentId(kind, enPath, lang) {
  if (kind === 'term' || kind === 'lesson') return `${kind}:${enPath.split('/').pop()}:${lang}`;
  return `${kind}:${lang === 'es' ? spanishPath(enPath) : enPath}`;
}

/** The lines under a "## heading" of a markdown text. */
export function sectionLines(markdown, heading) {
  const parts = markdown.split(/^## /m);
  const part = parts.find((p) => p.startsWith(`${heading}\n`));
  return part ? part.split('\n').slice(1).filter((l) => l.trim()) : [];
}

const absUrl = (path) => `${ORIGIN}${path === '/' ? '' : path}`;
const read = (outDir, rel) => readFileSync(join(outDir, rel), 'utf8');
const firstParagraph = (markdown) =>
  markdown
    .split(/\n\n+/)
    .map((p) => p.trim())
    .find((p) => p && !/^(#|Canonical:|Language:|Other language:|>|```|\$\$|---)/.test(p))
    ?.replace(/\s+/g, ' ') ?? '';
const clip = (s, n = 300) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);

/**
 * A lesson's description from its markdown copy: the first paragraph of prose after the header. The header is the
 * paragraph right after the "# title" (its canonical URL, language and other-language lines, in the copy's own
 * language: "Canonical:" or "Dirección canónica:"), so it is skipped by position, never by matching its labels.
 */
export function lessonDescription(markdown) {
  const parts = markdown.split(/\n\n+/);
  const at = parts.findIndex((p) => /^# /.test(p.trim()));
  return clip(firstParagraph(parts.slice(at + 2).join('\n\n')));
}

/**
 * A page copy with a reader's note under its "Canonical:" line (see noteFor), in the copy's language.
 * The note is what makes the rest true to read: a price list where nothing is on sale, a dated history.
 */
export function withNote(text, note, lang) {
  const line = note?.[lang] ?? note?.en;
  if (!line) return text;
  const at = text.indexOf('\n\n', text.indexOf('\nCanonical: ') + 1);
  if (text.indexOf('\nCanonical: ') < 0 || at < 0) throw new Error('withNote: the copy has no "Canonical:" line');
  return `${text.slice(0, at)}\n\n${line}${text.slice(at)}`;
}

/**
 * The note a page's copy carries in this build (pages.json `note` and `noteWhen`): the first `noteWhen` whose
 * condition holds, else `note`. `if` holds when any one of its settings does, `all` when every one does. The settings
 * are read from the environment the build ran in, which is where Amplify puts them; a value only in web/.env.local is
 * not seen here.
 */
export function noteFor(entry, env = process.env) {
  const holds = (condition) => {
    const at = condition.indexOf('=');
    return at === -1 ? Boolean(env[condition]) : env[condition.slice(0, at)] === condition.slice(at + 1);
  };
  return entry.noteWhen?.find((n) => (n.all ? n.all.every(holds) : n.if.some(holds))) ?? entry.note;
}

export async function run(outDir, { requireLab = false, log = console.log, warn = console.warn } = {}) {
  const requireWeb = createRequire(join(WEB, 'package.json'));
  const { pageDocument, linksIn } = await import(pathToFileURL(join(HERE, 'html-to-markdown.mjs')).href);
  const Ajv2020 = requireWeb('ajv/dist/2020').default;
  const config = JSON.parse(readFileSync(join(WEB, 'src', 'lib', 'agent', 'pages.json'), 'utf8'));

  const documents = [];
  let written = 0;

  // (a) Markdown copies of the "html" pages, and their documents.
  for (const entry of config.pages.filter((p) => p.markdown === 'html')) {
    const covered = expandEntry(outDir, entry);
    if (!covered.length) throw new Error(`pages.json ${entry.path} covers no exported page`);
    for (const { path, lang, en } of covered) {
      const file = htmlFileFor(path);
      if (!existsSync(join(outDir, file))) throw new Error(`pages.json ${entry.path}: ${file} is not in the export`);
      const page = pageDocument(read(outDir, file), absUrl(path));
      const doc = { ...page, text: withNote(page.text, noteFor(entry), lang) };
      const md = markdownFileFor(path);
      mkdirSync(dirname(join(outDir, md)), { recursive: true });
      writeFileSync(join(outDir, md), doc.text);
      written += 1;
      documents.push({
        id: documentId(entry.kind, en, lang),
        type: entry.kind,
        lang,
        title: doc.title,
        url: absUrl(path),
        markdownUrl: `${ORIGIN}/${md}`,
        description: doc.description,
        alternates: entry.es ? { en: absUrl(en), es: absUrl(spanishPath(en)) } : { en: absUrl(en) },
        text: doc.text,
      });
    }
  }

  // Lessons: their markdown is written by a route handler from the GUIDE; site.json carries it.
  for (const entry of config.pages.filter((p) => p.markdown === 'source')) {
    for (const en of expandEntry(outDir, { ...entry, es: false }).map((c) => c.path)) {
      const meta = pageDocument(read(outDir, htmlFileFor(en)), absUrl(en));
      for (const lang of entry.es ? ['en', 'es'] : ['en']) {
        const md = `${lang === 'es' ? 'es/' : ''}${en.slice(1)}/index.md`;
        if (!existsSync(join(outDir, md))) throw new Error(`${md} is not in the export (lesson markdown route)`);
        const text = read(outDir, md);
        const title = text.match(/^# (.+)$/m)?.[1] ?? meta.title;
        documents.push({
          id: documentId(entry.kind, en, lang),
          type: entry.kind,
          lang,
          title,
          url: absUrl(en),
          markdownUrl: `${ORIGIN}/${md}`,
          description: lang === 'en' && meta.description ? meta.description : lessonDescription(text),
          alternates: { en: absUrl(en) },
          text,
        });
      }
    }
  }

  // Tools: no text to convert. Their one paragraph is llms.txt's, so the two cannot disagree.
  const llms = read(outDir, 'llms.txt');
  const toolLines = sectionLines(llms, 'Browser-only tools');
  for (const entry of config.pages.filter((p) => p.markdown === 'none')) {
    const line = toolLines.find((l) => l.includes(`(${absUrl(entry.path)})`));
    if (!line) throw new Error(`llms.txt names no browser-only tool at ${entry.path}`);
    const paragraph = line.replace(/^- \[[^\]]*\]\([^)]*\):\s*/, '');
    const meta = pageDocument(read(outDir, htmlFileFor(entry.path)), absUrl(entry.path));
    documents.push({
      id: documentId(entry.kind, entry.path, 'en'),
      type: entry.kind,
      lang: 'en',
      title: meta.title,
      url: absUrl(entry.path),
      markdownUrl: null,
      description: paragraph,
      alternates: { en: absUrl(entry.path) },
      text: `# ${meta.title}\n\nCanonical: ${absUrl(entry.path)}\n\n${paragraph}\n\nMore: ${ORIGIN}/agents#browser-only\n`,
    });
  }

  // (b) site.json.
  const schema = (name) => `${ORIGIN}/schemas/${name}.v1.schema.json`;
  const site = {
    version: 1,
    generatedAt: new Date().toISOString(),
    site: { name: SITE_NAME, url: ORIGIN, llmsTxt: `${ORIGIN}/llms.txt`, sitemap: `${ORIGIN}/sitemap.xml` },
    data: {
      curriculum: { en: `${ORIGIN}/curriculum.json`, es: `${ORIGIN}/es/curriculum.json`, schema: schema('curriculum') },
      answers: { en: `${ORIGIN}/curriculum-answers.json`, es: `${ORIGIN}/es/curriculum-answers.json`, schema: schema('curriculum-answers') },
      progressBackup: { schema: schema('progress-backup') },
      playgroundShare: { schema: schema('playground-share') },
    },
    documents,
  };
  writeFileSync(join(outDir, 'site.json'), `${JSON.stringify(site)}\n`);

  // (c) Validate the data files against the committed schemas.
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  ajv.addFormat('uri', (s) => URL.canParse(s));
  ajv.addFormat('date-time', (s) => !Number.isNaN(Date.parse(s)));
  const checks = [
    ['site.json', 'site'],
    ['curriculum.json', 'curriculum'],
    ['es/curriculum.json', 'curriculum'],
    ['curriculum-answers.json', 'curriculum-answers'],
    ['es/curriculum-answers.json', 'curriculum-answers'],
  ];
  for (const [file, name] of checks) {
    const validate = ajv.getSchema(name) ?? (ajv.addSchema(JSON.parse(read(outDir, `schemas/${name}.v1.schema.json`)), name), ajv.getSchema(name));
    if (!validate(JSON.parse(read(outDir, file)))) {
      throw new Error(`${file} does not match schemas/${name}.v1.schema.json: ${ajv.errorsText(validate.errors)}`);
    }
  }

  // (d) Every URL the agent files name must be in the export.
  const named = [];
  const scan = (file) => {
    for (const url of siteUrlsIn(read(outDir, file))) named.push({ url, from: file });
  };
  for (const file of ['llms.txt', 'robots.txt', 'site.json', ...checks.slice(1).map(([f]) => f)]) scan(file);
  for (const file of ['agents.html', 'es/agents.html']) {
    if (!existsSync(join(outDir, file))) throw new Error(`${file} is not in the export`);
    for (const href of linksIn(read(outDir, file))) {
      if (href.startsWith(ORIGIN) || (href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/_next/'))) {
        named.push({ url: href, from: file });
      }
    }
  }
  const { missing, labUnchecked, checked } = checkUrls(outDir, named);
  if (missing.length) {
    const list = missing.slice(0, 20).map(({ url, from }) => `  ${url} (named in ${from})`).join('\n');
    throw new Error(`${missing.length} URL(s) named for agents are not in the export:\n${list}`);
  }
  if (labUnchecked.length) {
    const msg = `${labUnchecked.length} /lab URL(s) not checked: out/lab is absent (build web/public/lab with jupyterlite-build/build.sh)`;
    if (requireLab) throw new Error(msg);
    warn(`build-agent-files: warning: ${msg}`);
  }
  log(`build-agent-files: ${written} page copies, ${documents.length} documents in site.json, ${checked} URLs checked`);
  return { written, documents: documents.length, checked };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] ?? join(WEB, 'out');
  try {
    await run(outDir, { requireLab: process.env.AGENT_REQUIRE_LAB === '1' });
  } catch (err) {
    console.error(`build-agent-files: ${err.message}`);
    process.exit(1);
  }
}
