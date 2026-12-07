# Readiness Strip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Search readiness" strip and a readiness-aware verdict to the HTML report overview, backed by an additive `readiness` field in report.json (schema 1.3).

**Architecture:**
- A pure function in `src/analyze/readiness.ts` derives three signals from the inventory, the geo report and the site context.
- Website mode and repository mode attach the result to the report.
- The ES5 client renders it in the hero. Markdown adds one summary row.

**Tech Stack:** TypeScript, vitest, Playwright (browser tests), ES5 string client code.

**Spec:** `docs/superpowers/specs/2026-11-26-readiness-strip-design.md`

## Global Constraints

- Thresholds: `STRUCTURED_DATA_MIN_PERCENT = 50`, `CONTENT_PAGES_MIN = 10`, exported from `src/analyze/readiness.ts`.
- Coral (`--accent`) is never used in the strip.
- Labels are 3 words or fewer. EN/TR keys have parity. ES5 only in `client.ts`. Rendering goes through `el()`/textContent.
- The score, findings and `--fail-on` are untouched.
- `SCHEMA_VERSION = '1.3'`, and `readiness` is optional in the type.
- `dist/searvex.mjs` is rebuilt and committed. Never commit `docs/plan-*.md`, `docs/handoff-*.md` or `branding/`.

## Review Focus

- An older report without `readiness` is re-rendered: the strip is absent and the verdict is unchanged. The browser test renders a report with `readiness` deleted.
- An unreachable or robots-blocked target: no `readiness`, no strip. Covered by a unit test on the not-applicable path.
- Repository mode without a static site: every signal is not measured, `ready` is null, and the strip is hidden. Covered by a unit test.
- Zero content pages: structured data is not measured instead of a 0 % division. Covered by a unit test.
- Turkish UI: the strip strings change with the language switch. Covered by the browser test, which switches to TR.

---

### Task 1: `buildReadiness` engine + schema 1.3

**Files:**
- Create: `src/analyze/readiness.ts`
- Modify:
  - `src/analyze/audit.ts` (the `AuditReport` type and the website return)
  - `src/repo/audit.ts`
  - `src/contract.ts`
  - regenerate `schema/report.schema.json`
  - `docs/schema.md`
- Test: `test/unit/readiness.test.ts`

**Interfaces:**

```ts
export type SignalStatus = 'ok' | 'low' | 'not-measured';
export interface Readiness {
  ready: boolean | null;
  structuredData: { status: SignalStatus; partial?: true; pages?: number; of?: number; percent?: number };
  contentPages: { status: SignalStatus; partial?: true; pages?: number; indexable?: number; legal?: number; byType?: Record<string, number> };
  aiSearch: { status: SignalStatus; blocked?: string[]; llmsTxt?: 'present' | 'absent' | 'not-checked'; trainingBlocked?: number };
  thresholds: { structuredDataPercent: number; contentPages: number };
}
export function buildReadiness(input: {
  inventory: SiteInventory;
  geo: GeoReport;
  /** Per-URL "has a typed structured-data node" (pageSchemaTypes(...).size > 0); omitted ⇒ page data not available. */
  hasStructuredData?: (url: string) => boolean;
  partial?: boolean;
  /** False when robots.txt was never actually read (repository mode without a robots file). */
  robotsMeasured?: boolean;
}): Readiness;
export function notMeasuredReadiness(): Readiness;
export function structuredDataProbe(ctx: SiteContext): (url: string) => boolean;
```

The repository mode without a static site uses `notMeasuredReadiness()`. `byType` lists the top 5 page types among the indexable pages.

- [ ] Write tests:
  - 3 content pages and 0 with structured data → percent 0, low; content pages low;
  - boundary: 49 % low and 50 % ok; 9 pages low and 10 ok;
  - legal pages are excluded from both counts;
  - an AI search bot blocked → low, and `blocked` lists the token;
  - only training bots blocked and llms.txt absent → `aiSearch` ok;
  - `geo.bots` empty → not measured;
  - `robotsMeasured: false` → not measured;
  - no content pages → structured data not measured;
  - `notMeasuredReadiness().ready === null`;
  - a website fixture via `auditWebsite` includes `readiness`.
- [ ] Run the tests and see them fail.
- [ ] Implement the code, then wire it in:
  - website mode: `partial` comes from `result.truncated || result.interrupted`;
  - repository mode: the first static app's ctx, with `robotsMeasured` from `!!app.locations.robotsFile`, otherwise `notMeasuredReadiness()`.
- [ ] Bump `SCHEMA_VERSION`, run `npm run schema`, and update `docs/schema.md`. The schema tests must pass.
- [ ] Commit.

### Task 2: HTML strip + verdict + i18n

**Files:**
- Modify:
  - `src/report/client.ts` (`overview`)
  - `src/report/html.ts` (CSS)
  - `src/report/i18n.ts` (EN + TR keys)
- Test: `test/integration/html-reports.test.ts`

**Keys:**
- `rd.title`, `rd.note`
- labels: `rd.sd`, `rd.content`, `rd.ai`
- values: `rd.open`, `rd.blocked`
- states: `rd.low`, `rd.ok`, `rd.notMeasured`
- details: `rd.sd.detail`, `rd.content.detail`, `rd.ai.detail`, `rd.partial`, `rd.homepage`, `rd.llms`, `rd.training`
- links: `rd.showRows`, `rd.aiAccess`
- verdicts: `ov.verdict.noneNotReady`, `ov.verdict.goodNotReady`

The verdict copy is exactly as in the spec.

- [ ] Write a browser test on a report fixture with no structured data:
  - the verdict reads "No issues found. Not search-ready yet." or "Good shape. Not search-ready yet.";
  - `#p-overview .ready button` count is 3;
  - clicking the first button sets `aria-expanded=true` and shows a `.rdetail`;
  - "Show rows ›" activates the issues tab with the "show info" checkbox checked and the `sd.none` row visible;
  - no strip element has `rgb(184, 67, 45)` (`--accent`, light) in its computed colour or background;
  - in TR the title is "Arama hazırlığı";
  - with `readiness` deleted there is no `.ready`;
  - no page errors.
- [ ] Implement the strip, the disclosure, the verdict switch and the CSS (`.ready`, `.rd`, `.rd-dot.ok|low|na`, `.rdetail`). On mobile the items stack.
- [ ] Run the tests and the i18n parity check (the existing test, or add a `Object.keys(UI.en)` equals `Object.keys(UI.tr)` assertion if none exists).
- [ ] Commit.

### Task 3: Markdown row, docs, CHANGELOG, dist, screenshots

- [ ] Markdown summary row `Search readiness`, with a unit assertion in `test/unit/readiness.test.ts` that uses `renderMarkdown`.
- [ ] CHANGELOG "Unreleased" entry.
- [ ] `npm run build`, then commit `dist/searvex.mjs`.
- [ ] `node scripts/screenshots.mjs`, then commit the changed `docs/assets/*.webp`.
- [ ] Run the full `npm test` and typecheck. Open the PR and do not merge it.
