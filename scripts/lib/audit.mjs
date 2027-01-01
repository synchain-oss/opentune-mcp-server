// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// The npm audit gate of scripts/gates.mjs (the same code runs locally and in the CI `audit` job).
// The pure parts live here and are unit-tested in test/unit/audit-gate.test.ts with planted
// reports; gates.mjs only runs npm and git and hands the results over.
//
// What blocks:
// - runtime, that is what ships: what `npm audit --omit=dev` reports for the root package, plus
//   the packages the esbuild bundle inlines (the MCP SDK and zod are devDependencies, but their
//   code ships inside dist/opentune-mcp.mjs, so `--omit=dev` alone would miss them). An advisory
//   at RUNTIME_BLOCK_LEVEL or above blocks whether or not the base has it; below that, the rule
//   for devDependencies applies as well, so shipped code is never held more loosely than the
//   toolchain.
// - devDependencies of the root, and everything in the tool packages with a lockfile of their own
//   (scripts/mcpb-tool, scripts/claude-cli: build and check tooling, not part of the published
//   package): an advisory that is new compared with the merge base of the branch the change goes
//   into (any severity from DEV_NEW_BLOCK_LEVEL up). Both sides are audited in the same run
//   against the same advisory database, so an advisory published since the base was written
//   counts as already there and is only reported; a fix for one advisory is no longer held back
//   by the others.
// - when the base cannot be read (no merge base, a lockfile that cannot be read or audited), every
//   advisory counts as new: the gate fails closed and says why.
// What "the base" is in CI comes from `ci-checks.mjs scope`, so the second rule is stricter on a
// promotion than on a pull request into dev:
// - dev -> prod compares with origin/prod. Every build dependency that reached dev since the last
//   release is part of that change, so an advisory on it blocks the promotion even when dev only
//   reported it (for example one published after the dependency was merged): fix it on dev first.
// - a v* tag compares with origin/dev, whose lockfiles the tagged commit normally shares, so only
//   the runtime rule is left to block there.
// Everything else is reported in the row's note (CI copies the gates table into the step summary).
//
// Known limits, on the side of caution or left to other checks:
// - "new" compares advisories (`<package> <advisory>`), not install paths. A change that pulls in
//   one more vulnerable copy of a package the base already flags for the same advisory is
//   reported, not blocked: comparing paths would make every lockfile update that moves a package
//   (hoisting) look new. Adding vulnerable dependencies is left to a dependency review on pull
//   requests.
// - npm lists the vulnerable installs per package, not per advisory, so every advisory of a
//   package carries all of the package's vulnerable installs. An advisory that only hits a nested
//   devDependency copy can therefore count as runtime when the inlined copy of the same package
//   has another advisory: it may block too much, never too little.
// - the base is not bundled, so what it inlined is not known. An advisory below RUNTIME_BLOCK_LEVEL
//   that the base has on a devDependency is still "already there" when the change starts to inline
//   that package; THIRD-PARTY-NOTICES.md changes in the same pull request and shows it.

/** npm's severities, lowest first. */
export const SEVERITIES = Object.freeze(['info', 'low', 'moderate', 'high', 'critical']);

/** Runtime advisories at this level or above block. */
export const RUNTIME_BLOCK_LEVEL = 'high';

/** Every other advisory (and a runtime one below RUNTIME_BLOCK_LEVEL) blocks at this level or above when new. */
export const DEV_NEW_BLOCK_LEVEL = 'low';

/**
 * Directories with a package.json and a package-lock.json of their own that the gate audits: the
 * root, and the pinned tool installs (the MCPB CLI and the Claude Code CLI) that the build and the
 * checks run.
 */
export const AUDIT_PACKAGES = Object.freeze(['.', 'scripts/mcpb-tool', 'scripts/claude-cli']);

/** The one package that ships (the bundle and the npm package are built from it). */
export const SHIPPING_PACKAGE = '.';

/** Where the advisories come from: npm's public registry, which the lockfiles resolve from as well. */
export const AUDIT_REGISTRY = 'https://registry.npmjs.org/';

/** How many findings a row's note lists before it says how many more there are. */
const NOTE_LIMIT = 12;

/** True when `severity` is `level` or worse. Unknown severities count as the worst. */
export function severityAtLeast(severity, level) {
  const s = SEVERITIES.indexOf(severity);
  const l = SEVERITIES.indexOf(level);
  if (l === -1) throw new Error(`unknown severity level ${JSON.stringify(level)}`);
  return s === -1 || s >= l;
}

/** Rank of a severity for comparing two findings; an unknown one ranks above critical. */
function severityRank(severity) {
  const i = SEVERITIES.indexOf(severity);
  return i === -1 ? SEVERITIES.length : i;
}

/**
 * Arguments of npm for one audit report. Nothing that decides the scope is left to the machine's
 * npm configuration, which could otherwise empty the report without an error: NODE_ENV=production
 * or an `omit` setting drops devDependencies (the inlined packages with them), `offline` makes
 * npm audit print a clean report without asking the registry, and a `registry` that is a mirror or
 * proxy without advisories may answer with an empty list, which npm also prints as a clean report.
 * `--package-lock-only`: the report comes from the lockfile alone, the same way for the working
 * tree and for a base that only exists as a lockfile in a temporary directory.
 * @param {{ omitDev: boolean }} options
 * @returns {string[]}
 */
export function auditArgs({ omitDev }) {
  return [
    'audit',
    '--json',
    '--package-lock-only',
    '--offline=false',
    `--registry=${AUDIT_REGISTRY}`,
    '--include=optional',
    '--include=peer',
    omitDev ? '--omit=dev' : '--include=dev',
  ];
}

/**
 * Lockfiles among the repository's files that the gate would not judge: a package-lock.json outside
 * AUDIT_PACKAGES, and any npm-shrinkwrap.json, which npm reads instead of the package-lock.json next
 * to it while readAuditBase compares the package-lock.json.
 * @param {string[]} files paths relative to the repository root, with forward slashes
 * @returns {string[]} one problem per file
 */
export function lockfileProblems(files) {
  const problems = [];
  for (const file of files) {
    const slash = file.lastIndexOf('/');
    const dir = slash === -1 ? '.' : file.slice(0, slash);
    const name = file.slice(slash + 1);
    if (name === 'npm-shrinkwrap.json')
      problems.push(`${file}: npm audits it instead of package-lock.json, which the gate compares; remove it`);
    else if (name === 'package-lock.json' && !AUDIT_PACKAGES.includes(dir))
      problems.push(`${file} is not audited; add ${dir} to AUDIT_PACKAGES in scripts/lib/audit.mjs`);
  }
  return problems;
}

/**
 * Checks the packages the bundle inlines against the lockfile that is audited, and returns them.
 * npm names the vulnerable installs by lockfile path, so a path the lockfile does not have (the
 * bundle resolved node_modules in a parent directory or behind a link, or the install is out of
 * date) would match no advisory, and an inlined package would pass for a devDependency.
 * @param {string[]} roots install paths of the inlined packages (bundledPackageRoots)
 * @param {{ packages?: Record<string, unknown> }} lock the root package-lock.json
 * @returns {string[]}
 */
export function shippedLockPaths(roots, lock) {
  if (roots.length === 0)
    throw new Error(
      'the bundle inlines no package, but the MCP SDK and zod ship inside it: cannot tell what is runtime',
    );
  const missing = roots.filter((root) => !Object.hasOwn(lock.packages ?? {}, root));
  if (missing.length)
    throw new Error(
      `the bundle inlines ${missing.join(', ')}, which package-lock.json does not list at that path: ` +
        'cannot tell what is runtime; run npm ci in this checkout',
    );
  return [...roots];
}

/**
 * @typedef {{ key: string, name: string, id: string, severity: string, title: string, url: string,
 *   nodes: string[] }} Advisory
 *   `key` identifies one advisory on one package (`<package> <advisory URL or id>`); `nodes` are the
 *   lockfile paths of the vulnerable installs
 */

/**
 * Parses the output of `npm audit --json` (report version 2, npm 7 and later) into the advisories
 * it lists, one per package and advisory. A report without advisories gives an empty list. An entry
 * that cannot be judged (no install path, no advisory, a reference to a package that the report
 * does not list, an advisory without an id) is an error: skipping it could hide an advisory.
 * @param {string} text
 * @returns {Advisory[]}
 */
export function parseAuditReport(text) {
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    throw new Error('npm audit did not print a JSON report');
  }
  if (report && typeof report === 'object' && report.error) {
    const e = report.error;
    // A failed request (no network, an error status) leaves `error` empty and says why in `message`.
    throw new Error(`npm audit failed: ${e.summary || e.code || report.message || JSON.stringify(e)}`.trim());
  }
  if (
    !report ||
    typeof report !== 'object' ||
    report.auditReportVersion !== 2 ||
    !report.vulnerabilities ||
    typeof report.vulnerabilities !== 'object' ||
    Array.isArray(report.vulnerabilities)
  ) {
    throw new Error('npm audit printed JSON that is not an audit report (auditReportVersion 2)');
  }
  /** @type {Map<string, Advisory>} */
  const advisories = new Map();
  for (const [pkgName, vuln] of Object.entries(report.vulnerabilities)) {
    if (!vuln || typeof vuln !== 'object') {
      throw new Error(`npm audit printed an entry for ${pkgName} that is not an object`);
    }
    const { nodes, via: causes } = vuln;
    if (!Array.isArray(nodes) || nodes.length === 0 || !nodes.every((n) => typeof n === 'string' && n)) {
      throw new Error(`npm audit printed an entry for ${pkgName} without the paths of its installs`);
    }
    if (!Array.isArray(causes) || causes.length === 0) {
      throw new Error(`npm audit printed an entry for ${pkgName} without its advisories`);
    }
    for (const via of causes) {
      // A string names the dependency a package is affected through; the advisory itself is listed
      // (as an object) under the package that has it.
      if (typeof via === 'string' && Object.hasOwn(report.vulnerabilities, via)) continue;
      if (!via || typeof via !== 'object') {
        throw new Error(
          `npm audit lists ${pkgName} as affected through ${JSON.stringify(via)}, which it does not list`,
        );
      }
      const name = typeof via.name === 'string' && via.name ? via.name : pkgName;
      const url = typeof via.url === 'string' ? via.url : '';
      const id = url ? (url.split('/').filter(Boolean).pop() ?? url) : String(via.source ?? via.title ?? '');
      if (!id) throw new Error(`npm audit printed an advisory for ${name} without a URL or an id`);
      const key = `${name} ${url || id}`;
      const severity = typeof via.severity === 'string' ? via.severity : 'unknown';
      const previous = advisories.get(key);
      advisories.set(key, {
        key,
        name,
        id,
        severity: previous && severityRank(previous.severity) > severityRank(severity) ? previous.severity : severity,
        title: typeof via.title === 'string' ? via.title : '',
        url,
        nodes: [...new Set([...(previous?.nodes ?? []), ...nodes])].sort(),
      });
    }
  }
  return [...advisories.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/**
 * The advisories of one `npm audit --json` run. npm exits non-zero whenever it finds something, so
 * the report decides and not the status; but a failing run whose report lists no advisory is not a
 * clean result, and it throws instead of passing.
 * @param {{ status: number | null, stdout: string }} run
 * @returns {Advisory[]}
 */
export function parseAuditRun({ status, stdout }) {
  const advisories = parseAuditReport(stdout);
  if (status !== 0 && advisories.length === 0) {
    throw new Error(`npm audit exited with ${status ?? 'no exit status'} but its report lists no advisory`);
  }
  return advisories;
}

/**
 * @typedef {{ state: 'same' } | { state: 'read', full: Advisory[] } | { state: 'absent' } |
 *   { state: 'unreadable', reason: string }} AuditBase
 *   `same`: the base has the same package.json and lockfile, so its report equals the current
 *   one; `read`: the base's lockfile was audited; `absent`: the base has no such package (every
 *   advisory is new); `unreadable`: the base could not be read or audited
 */

/**
 * @typedef {{
 *   exists: (rel: string) => boolean,
 *   baseBlob: (rel: string) => string,
 *   workBlob: (rel: string) => string,
 *   show: (rel: string) => string | Uint8Array,
 *   audit: (files: { name: string, content: string | Uint8Array }[]) => Advisory[] | Promise<Advisory[]>,
 * }} AuditBaseIo
 *   what readAuditBase needs from git and npm, with paths relative to the repository root:
 *   `exists` whether the base has the file, `baseBlob` / `workBlob` the object id of the file at
 *   the base / in the working tree, `show` its content at the base, and `audit` the full report of
 *   a package made of the given files (package.json and package-lock.json)
 */

/**
 * The base report of the package in `dir`. Never throws: a base that cannot be read comes back as
 * `unreadable` with the reason, and the verdict then fails closed.
 * @param {string | Error} mergeBase the merge base commit, or why there is none
 * @param {string} dir
 * @param {AuditBaseIo} io
 * @returns {Promise<AuditBase>}
 */
export async function readAuditBase(mergeBase, dir, io) {
  if (mergeBase instanceof Error) return { state: 'unreadable', reason: mergeBase.message };
  const names = ['package.json', 'package-lock.json'];
  const files = names.map((f) => (dir === '.' ? f : `${dir}/${f}`));
  try {
    if (!files.every((rel) => io.exists(rel))) return { state: 'absent' };
    if (files.every((rel) => io.baseBlob(rel) === io.workBlob(rel))) return { state: 'same' };
    const full = await io.audit(files.map((rel, i) => ({ name: names[i], content: io.show(rel) })));
    return { state: 'read', full };
  } catch (error) {
    return { state: 'unreadable', reason: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * @typedef {{ dir: string, runtime: Advisory[], full: Advisory[], base: AuditBase }} AuditedPackage
 *   `runtime` is the report of `npm audit --omit=dev` (read for SHIPPING_PACKAGE only; the tool
 *   packages may pass an empty list), `full` the report with devDependencies
 */

/**
 * @typedef {{ dir: string, kind: 'runtime' | 'dev', advisory: Advisory, why: string }} AuditFinding
 */

/**
 * Sorts every advisory into blocking and reported.
 * @param {AuditedPackage[]} packages
 * @param {{ shipped?: string[] }} [options] `shipped`: lockfile paths (`node_modules/<name>`) of the
 *   packages the bundle inlines; they count as runtime in the root package
 * @returns {{ blocking: AuditFinding[], reported: AuditFinding[], baseNotes: string[] }}
 */
export function auditVerdict(packages, { shipped = [] } = {}) {
  const shippedSet = new Set(shipped);
  /** @type {AuditFinding[]} */
  const blocking = [];
  /** @type {AuditFinding[]} */
  const reported = [];
  const baseNotes = [];
  for (const { dir, runtime, full, base } of packages) {
    const shipping = dir === SHIPPING_PACKAGE;
    // Only the root ships: its --omit=dev report plus whatever the bundle inlines. The tool
    // packages are build and check tooling; their --omit=dev report is not runtime.
    /** @type {Map<string, Advisory>} */
    const runtimeByKey = new Map();
    if (shipping) {
      for (const a of runtime) runtimeByKey.set(a.key, a);
      for (const a of full) if (a.nodes.some((n) => shippedSet.has(n))) runtimeByKey.set(a.key, a);
    }

    /** @type {Set<string> | null} */
    let baseKeys;
    let newBecause = 'new since the base';
    if (base.state === 'same') baseKeys = new Set(full.map((a) => a.key));
    else if (base.state === 'read') baseKeys = new Set(base.full.map((a) => a.key));
    else if (base.state === 'absent') {
      baseKeys = new Set();
      newBecause = 'the package is not on the base';
      baseNotes.push(`${dir}: not on the base, so every advisory is new`);
    } else {
      baseKeys = null;
      newBecause = 'base unreadable so counted as new';
      baseNotes.push(`${dir}: base unreadable (${base.reason}), so every advisory counts as new`);
    }
    const isNew = (a) => baseKeys === null || !baseKeys.has(a.key);

    // Runtime: high and above always blocks; below that, the devDependency rule still applies,
    // so shipped code is never held to a looser standard than the toolchain.
    for (const a of runtimeByKey.values()) {
      const where = runtime.some((r) => r.key === a.key) ? 'runtime' : 'runtime (inlined into the bundle)';
      if (severityAtLeast(a.severity, RUNTIME_BLOCK_LEVEL))
        blocking.push({ dir, kind: 'runtime', advisory: a, why: `${where}, ${RUNTIME_BLOCK_LEVEL} or above` });
      else if (isNew(a) && severityAtLeast(a.severity, DEV_NEW_BLOCK_LEVEL))
        blocking.push({ dir, kind: 'runtime', advisory: a, why: `${where}, ${newBecause}` });
      else
        reported.push({
          dir,
          kind: 'runtime',
          advisory: a,
          why: isNew(a)
            ? `${where}, ${newBecause}, below ${DEV_NEW_BLOCK_LEVEL}`
            : `${where}, below ${RUNTIME_BLOCK_LEVEL}, already on the base`,
        });
    }

    const what = shipping ? 'devDependency' : 'build tool';
    for (const a of full) {
      if (runtimeByKey.has(a.key)) continue;
      if (isNew(a) && severityAtLeast(a.severity, DEV_NEW_BLOCK_LEVEL))
        blocking.push({ dir, kind: 'dev', advisory: a, why: `${what}, ${newBecause}` });
      else
        reported.push({
          dir,
          kind: 'dev',
          advisory: a,
          why: isNew(a) ? `${what}, ${newBecause}, below ${DEV_NEW_BLOCK_LEVEL}` : `${what}, already on the base`,
        });
    }
  }
  return { blocking, reported, baseNotes };
}

/**
 * Reads the reports of every package in AUDIT_PACKAGES and judges them. gates.mjs passes npm and
 * git in, so that what is read for which package, and that the inlined packages reach the
 * verdict, is tested with planted reports like the rules themselves.
 * @param {{
 *   shipped: string[],
 *   report: (dir: string, options: { omitDev: boolean }) => Advisory[] | Promise<Advisory[]>,
 *   readBase: (dir: string) => AuditBase | Promise<AuditBase>,
 * }} io `shipped`: lockfile paths of the packages the bundle inlines (shippedLockPaths)
 * @returns {Promise<ReturnType<typeof auditVerdict>>}
 */
export async function auditPackages({ shipped, report, readBase }) {
  if (!shipped?.length) throw new Error('no inlined package was passed: cannot tell what is runtime');
  const packages = [];
  for (const dir of AUDIT_PACKAGES) {
    packages.push({
      dir,
      // Only the root ships; the tool packages are judged on their full report alone.
      runtime: dir === SHIPPING_PACKAGE ? await report(dir, { omitDev: true }) : [],
      full: await report(dir, { omitDev: false }),
      base: await readBase(dir),
    });
  }
  return auditVerdict(packages, { shipped });
}

/** One finding as a short label: `[<dir>: ]<package> <severity> <advisory id>`. */
export function findingLabel({ dir, advisory }) {
  return `${dir === '.' ? '' : `${dir}: `}${advisory.name} ${advisory.severity} ${advisory.id}`;
}

function listFindings(findings) {
  const labels = findings.map(findingLabel);
  const shown = labels.slice(0, NOTE_LIMIT).join(', ');
  return labels.length > NOTE_LIMIT ? `${shown}, and ${labels.length - NOTE_LIMIT} more` : shown;
}

/** Reported findings grouped by package: `[<dir>: ]<package> (<n> advisories, worst <severity>)`. */
function groupFindings(findings) {
  /** @type {Map<string, { count: number, worst: string }>} */
  const groups = new Map();
  for (const { dir, advisory } of findings) {
    const label = `${dir === '.' ? '' : `${dir}: `}${advisory.name}`;
    const group = groups.get(label) ?? { count: 0, worst: SEVERITIES[0] };
    group.count += 1;
    if (severityRank(advisory.severity) > severityRank(group.worst)) group.worst = advisory.severity;
    groups.set(label, group);
  }
  return [...groups]
    .map(
      ([label, { count, worst }]) => `${label} (${count} ${count === 1 ? 'advisory' : 'advisories'}, worst ${worst})`,
    )
    .join(', ');
}

/**
 * The gates row for a verdict.
 * @param {{ blocking: AuditFinding[], reported: AuditFinding[], baseNotes: string[] }} verdict
 * @param {{ packages: string[], base: string }} context the audited directories and the base the
 *   advisories were compared with
 * @returns {{ result: 'PASS' | 'FAIL', note: string }}
 */
export function auditRow({ blocking, reported, baseNotes }, { packages, base }) {
  const scope =
    `audited ${packages.join(', ')}; runtime (the root's --omit=dev, plus the packages inlined into the bundle) ` +
    `blocks at ${RUNTIME_BLOCK_LEVEL} or above; everything else, runtime below ${RUNTIME_BLOCK_LEVEL} included, ` +
    `blocks only on advisories new since ${base}`;
  const parts = [];
  if (blocking.length) parts.push(`blocking (${blocking.length}): ${listFindings(blocking)}`);
  if (baseNotes.length) parts.push(baseNotes.join('; '));
  parts.push(
    reported.length
      ? `reported only, not blocking (${reported.length}): ${groupFindings(reported)}`
      : 'nothing else reported',
  );
  parts.push(scope);
  return { result: blocking.length ? 'FAIL' : 'PASS', note: parts.join('. ') };
}
