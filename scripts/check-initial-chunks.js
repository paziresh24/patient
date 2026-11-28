#!/usr/bin/env node
/**
 * DR-08 (ghane/docs/dev-requests/dr-08-listing-pagespeed.md §۱۲) — گاردِ «حملِ کدِ سنگین در
 * chunkِ initial».
 *
 * چرا وجود دارد: یک کلاسِ باگ تکرار شد — گیتِ runtime دورِ *استفاده* گذاشته شد
 * (مثلاً isPWA() برای Firebase) در حالی که *import* استاتیک ماند، پس webpack
 * کتابخانه را در گرافِ initialِ هر صفحه نگه داشت و مرورگر آن را eager دانلود/parse کرد. این باگ در
 * code review دیده نمی‌شود (کد کاملاً درست به‌نظر می‌رسد) و فقط در خروجیِ build دیدنی است.
 *
 * این اسکریپت همان تستی است که دستی روی production زده شد، ولی خودکار: build-manifestِ واقعی را
 * می‌خواند، فایل‌های initialِ صفحه‌ها را جمع می‌کند و مطمئن می‌شود امضای هیچ‌کدام از پکیج‌های
 * denylist داخلشان نیست.
 *
 * اجرا (بعد از `next build`):
 *   node scripts/check-initial-chunks.js            # پیش‌فرض: .next
 *   node scripts/check-initial-chunks.js --dir .next --max-kb 4500   # یک سقفِ واحد به‌جای PAGE_BUDGET_KB
 *
 * مرزِ اعتبار: این گارد فقط «آیا این پکیج در گرافِ initial هست؟» را جواب می‌دهد. اندازه‌ی کلِ
 * bundle و متریک‌های کاربر (LCP/TBT) کارِ گیتِ Lighthouse در `lighthouserc.js` است — این دو مکمل‌اند.
 *
 * ۲۰۲۶-۱۱-۲۸ — گاردِ دوم، سینتکس: `||=`، `&&=` و `??=` (ES2021) در **همهٔ** chunkهای client (lazy هم)
 * جست‌وجو می‌شوند. کروم ۸۰ تا ۸۴ هنگامِ parse به این عملگرها SyntaxError می‌دهد و صفحه بالا نمی‌آید
 * (PATIENT-C3، ۲۴ تا ۲۸ نوامبر: حدود ۴٫۶ هزار رویداد در روز) در حالی که همهٔ بودجه‌های بالا سبز بودند —
 * این باگ در code review و در حجم دیده نمی‌شود. tests: scripts/check-initial-chunks.test.mjs
 */

const fs = require('fs');
const path = require('path');

/** پکیج‌هایی که ثابت شده نباید در گرافِ initialِ صفحاتِ عمومی باشند + امضای قابل‌اتکا در خروجیِ minified. */
const DENYLIST = [
  {
    package: 'firebase / @firebase',
    marker: /@firebase\/(analytics|app|installations)/,
    why: 'فقط داخلِ PWA لازم است (src/firebase/analytics.ts پشتِ گیتِ isPWA()) — باید async بماند',
  },
];

/**
 * صفحاتی که گارد رویشان اعمال می‌شود (پرترافیک‌ترین‌های ورودیِ گوگل و اپ + shell مشترک) و بودجه‌ی
 * حجمِ خامِ JSِ initialِ هر کدام (KB، همان عددی که این اسکریپت چاپ می‌کند).
 *
 * بودجه = اندازه‌ی واقعی بعد از docs/performance.md §۳.۲۳ + حدود ۵٪ جا. هدف این است که هیچ MRای بی‌صدا
 * صفحه را سنگین‌تر نکند (همان اتفاقی که commons را به ۱.۱MB و هر صفحه را به ~۳.۳MB رساند).
 * اگر رشدِ واقعی و لازم است: عدد را در همان MR بالا ببر و دلیلش را در توضیحِ MR بنویس.
 * اگر صفحه سبک‌تر شد: عدد را پایین بیاور تا جای خالی پر نشود.
 */
// 2026-11-24: lean home (§۳.۳۰) and the whole chain measured together, lowered to the new sizes + ~5%. They include
// Sentry (!1130: ~315KB raw on every page — core, browser, replay), which is in `_app`'s first scripts.
const PAGE_BUDGET_KB = {
  '/_app': 820,
  '/': 865,
  '/apphome': 1400,
  '/s/[[...params]]': 2360,
  '/dr/[slug]': 2530,
};
const WATCHED_PAGES = Object.keys(PAGE_BUDGET_KB);

function parseArgs(argv) {
  const args = { dir: '.next', maxKb: 0 };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--dir') args.dir = argv[i + 1];
    if (argv[i] === '--max-kb') args.maxKb = Number(argv[i + 1]);
  }
  return args;
}

/**
 * runtimeِ webpack **نامِ همه‌ی chunkها** را نگه می‌دارد — از جمله chunkهای async — تا بتواند
 * هنگامِ نیاز لودشان کند. اسکنِ محتوای این فایل برای denylist false positive می‌دهد.
 */
const RUNTIME_CHUNK = /[\\/]webpack-[^\\/]+\.js$/;

function initialFilesFor(manifest, page) {
  const root = manifest.rootMainFiles || [];
  const app = manifest.pages['/_app'] || [];
  const own = manifest.pages[page] || [];
  return [...new Set([...root, ...app, ...own])].filter(file => file.endsWith('.js'));
}

/**
 * `browserslist` in package.json promises `chrome >= 64`. `||=`, `&&=` and `??=` are ES2021: Chromium 80-84
 * throw `SyntaxError: Unexpected token '='` while *parsing* the chunk, so React never starts and the page
 * stays half-rendered (PATIENT-C3, 2026-11-24..28). SWC lowers only what goes through next-swc-loader — our
 * code and `transpilePackages`. A dependency that is not listed there ships its own syntax as-is, whatever
 * `browserslist` says (react-aria / react-stately did), and nothing in code review shows it.
 */
const LOGICAL_ASSIGNMENT = /^\|\|=$|^&&=$|^\?\?=$/;
const OPERATOR_TEXT = /\|\|=|&&=|\?\?=/;

/**
 * Next ships its own acorn copy, so the guard has no dependency of its own to keep in sync. It is looked up
 * from each of `roots`: in CI this script is the GitLab checkout, which has no node_modules, while the app
 * and its node_modules are inside the image under /app, next to the /app/.next that is being checked.
 */
function loadAcorn(roots = [__dirname, process.cwd()]) {
  for (const id of ['next/dist/compiled/acorn', 'acorn']) {
    for (const root of roots) {
      try {
        return require(require.resolve(id, { paths: [root] }));
      } catch {
        // try the next location
      }
    }
  }
  return null;
}

function listJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJsFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

/** Depth-first over every object of the tree, without recursion: minified trees are far deeper than a call stack. */
function findNode(root, matches) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) stack.push(node[i]);
      continue;
    }
    if (typeof node.type === 'string' && matches(node)) return node;
    for (const key of Object.keys(node)) {
      if (key === 'type') continue;
      const child = node[key];
      if (child && typeof child === 'object') stack.push(child);
    }
  }
  return null;
}

function positionOf(code, index) {
  const before = code.slice(0, index);
  return {
    index,
    line: before.split('\n').length,
    column: index - before.lastIndexOf('\n') - 1,
    snippet: code.slice(Math.max(0, index - 40), index + 43).replace(/\s+/g, ' '),
  };
}

/**
 * Where a parser pinned to ES2020 gives up: right at the operator, as Chromium 80-84 does. Null when it fails
 * somewhere else.
 */
function operatorAtParseError(acorn, code) {
  for (const sourceType of ['script', 'module']) {
    try {
      acorn.parse(code, { ecmaVersion: 2020, sourceType, allowHashBang: true });
    } catch (error) {
      const index = Number(error.pos) - 2;
      const operator = code.slice(index, index + 3);
      if (LOGICAL_ASSIGNMENT.test(operator)) return { operator, index };
    }
  }
  return null;
}

/**
 * The first logical-assignment operator in a client chunk: `{ operator, index, line, column, snippet }`, or
 * null when there is none. When the chunk cannot be parsed, `unparsable: true` and the operator as far as it
 * could be confirmed — null when the text was only text.
 */
function findLogicalAssignment(code, acorn = loadAcorn()) {
  const textIndex = code.search(OPERATOR_TEXT);
  if (textIndex === -1) return null;

  let reason = 'no JavaScript parser';
  if (acorn) {
    for (const sourceType of ['script', 'module']) {
      let ast;
      try {
        ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType, allowHashBang: true });
      } catch (error) {
        reason = error.message;
        continue;
      }
      // The newest grammar, so an unrelated ES2021 construct ahead of the operator does not hide it.
      const node = findNode(ast, n => n.type === 'AssignmentExpression' && LOGICAL_ASSIGNMENT.test(n.operator));
      if (!node) return null;
      return { operator: node.operator, ...positionOf(code, code.indexOf(node.operator, node.left.end)) };
    }
  }

  const pinned = acorn ? operatorAtParseError(acorn, code) : null;
  return {
    unparsable: true,
    reason,
    // Without a parser at all the raw text is all there is; with one, text it did not confirm stays unconfirmed.
    operator: pinned ? pinned.operator : acorn ? null : code.slice(textIndex, textIndex + 3),
    ...positionOf(code, pinned ? pinned.index : textIndex),
  };
}

/**
 * Every client chunk under `<dir>/static/chunks`, lazy ones included: a lazy chunk with the operator breaks
 * the page it is loaded on exactly like an initial one. `violations` fail the gate; `problems` mean the guard
 * could not run (also a failure — never a pass); `warnings` are chunks it could not fully parse.
 */
function scanClientChunkSyntax(dir, { acorn = loadAcorn() } = {}) {
  const chunksDir = path.join(dir, 'static', 'chunks');
  const result = { files: 0, violations: [], warnings: [], problems: [] };
  if (!acorn) result.problems.push('no JavaScript parser (next/dist/compiled/acorn, then acorn)');
  if (!fs.existsSync(chunksDir)) {
    result.problems.push(`${chunksDir}: not found`);
    return result;
  }

  const files = listJsFiles(chunksDir);
  result.files = files.length;
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    // A chunk without the characters cannot hold the operator; the rest is read with a real parser.
    if (!OPERATOR_TEXT.test(code)) continue;
    const hit = findLogicalAssignment(code, acorn);
    if (!hit) continue;
    const entry = { file: path.relative(dir, file), ...hit };
    // Unparsable: a confirmed operator still fails, operator-like text alone is only reported.
    if (!entry.unparsable || entry.operator) result.violations.push(entry);
    else {
      result.warnings.push(
        `${entry.file}:${entry.line}:${entry.column} parse نشد (${entry.reason}) — متنی شبیه عملگر، عملگر شمرده نشد.`
      );
    }
  }
  return result;
}

function main() {
  const { dir, maxKb } = parseArgs(process.argv);
  const manifestPath = path.join(dir, 'build-manifest.json');

  if (!fs.existsSync(manifestPath)) {
    console.error(`✗ ${manifestPath} پیدا نشد — این اسکریپت باید بعد از \`next build\` اجرا شود.`);
    process.exit(2);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const violations = [];
  let failed = false;

  for (const page of WATCHED_PAGES) {
    if (!manifest.pages[page]) {
      console.error(`✗ صفحه‌ی «${page}» در build-manifest نیست — نام صفحه عوض شده؟ گارد بی‌اثر می‌ماند.`);
      process.exit(2);
    }

    const files = initialFilesFor(manifest, page);
    let totalBytes = 0;

    for (const file of files) {
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) continue;
      totalBytes += fs.statSync(full).size;
      if (RUNTIME_CHUNK.test(full)) continue;
      const content = fs.readFileSync(full, 'utf8');
      for (const entry of DENYLIST) {
        if (entry.marker.test(content)) {
          violations.push({ page, file, ...entry });
        }
      }
    }

    const totalKb = Math.round(totalBytes / 1024);
    console.log(`${page}: ${files.length} فایلِ initial، مجموعِ خام ${totalKb}KB`);

    const budgetKb = maxKb || PAGE_BUDGET_KB[page];
    if (budgetKb && totalKb > budgetKb) {
      console.error(`✗ بودجه شکست: ${totalKb}KB > ${budgetKb}KB برای ${page}`);
      failed = true;
    }
  }

  if (violations.length) {
    failed = true;
    console.error('\n✗ کدِ سنگین در گرافِ initial پیدا شد:\n');
    for (const v of violations) {
      console.error(`  • ${v.package}  →  ${v.file}   (صفحه: ${v.page})`);
      console.error(`    چرا مهم است: ${v.why}`);
    }
    console.error(
      '\n  رفعِ معمول: importِ استاتیک را به `next/dynamic` یا `import()` تبدیل کن — گذاشتنِ `if` دورِ\n' +
        '  *استفاده* کافی نیست؛ webpack بر اساسِ *import* تصمیم می‌گیرد.\n'
    );
  }

  // Syntax guard — every client chunk, lazy ones included (scanClientChunkSyntax). The parser is also looked
  // up next to the build directory: that is where the CI image keeps node_modules (see loadAcorn).
  const syntax = scanClientChunkSyntax(dir, { acorn: loadAcorn([__dirname, process.cwd(), path.dirname(path.resolve(dir))]) });
  for (const warning of syntax.warnings) console.warn(`⚠ ${warning}`);

  if (syntax.violations.length) {
    failed = true;
    console.error('\n✗ عملگرِ انتسابِ منطقی (ES2021) در chunkهای client پیدا شد:\n');
    for (const v of syntax.violations) {
      console.error(`  • ${v.file}:${v.line}:${v.column}${v.unparsable ? '  (parse کامل نشد؛ متنِ خام)' : ''}`);
      console.error(`    ${v.snippet}`);
    }
    console.error(
      '\n  چرا مهم است: کروم ۸۰ تا ۸۴ هنگامِ parse به `||=`، `&&=` و `??=` SyntaxError می‌دهد و صفحه بالا نمی‌آید.\n' +
        '  رفع: SWC فقط کدی را پایین می‌آورد که از next-swc-loader رد شود. پکیجِ node_modules را با نامِ دقیق به\n' +
        '  `transpilePackages` در next.config.js اضافه کن — `browserslist` به‌تنهایی به پکیج‌ها نمی‌رسد.\n'
    );
  }

  if (failed) process.exit(1);
  if (syntax.problems.length) {
    for (const problem of syntax.problems) console.error(`✗ گاردِ سینتکس بی‌اثر ماند: ${problem}`);
    process.exit(2);
  }
  console.log(
    `\n✓ همه‌ی صفحاتِ پایش‌شده در بودجه‌اند، هیچ پکیجِ denylist در گرافِ initialشان نیست ` +
      `و هیچ‌کدام از ${syntax.files} chunkِ client عملگرِ انتسابِ منطقی (ES2021) ندارد.`
  );
}

// Started directly it is the CI gate; required, it exposes the guards to the test.
if (require.main === module) main();

module.exports = { findLogicalAssignment, loadAcorn, scanClientChunkSyntax };

