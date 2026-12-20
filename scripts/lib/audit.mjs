// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// The npm audit gate of scripts/gates.mjs (the same code runs locally and in the CI `audit` job).
// The pure parts live here and are unit-tested in test/unit/audit-gate.test.ts with planted
// reports; gates.mjs only runs npm and git and hands the results over.
//
// What blocks:
// - runtime: an advisory at RUNTIME_BLOCK_LEVEL or above in what runs or ships. That is every
//   package that `npm audit --omit=dev` reports for the root and for the tool packages with a
//   lockfile of their own (AUDIT_PACKAGES), plus the packages the esbuild bundle inlines: the MCP
//   SDK and zod are devDependencies, but their code ships inside dist/opentune-mcp.mjs, so
//   `--omit=dev` alone would miss them.
// - devDependencies: an advisory that is new compared with the merge base of the branch the
//   change goes into (any severity from DEV_NEW_BLOCK_LEVEL up). Both sides are audited in the
//   same run against the same advisory database, so an advisory published since the base was
//   written counts as already there and is only reported; a fix for one advisory is no longer
//   held back by the others.
// - when the base cannot be read (no merge base, a lockfile that cannot be read or audited), every
//   devDependency advisory counts as new: the gate fails closed and says why.
// Everything else is reported in the row's note (CI copies the gates table into the step summary).

/** npm's severities, lowest first. */
export const SEVERITIES = Object.freeze(['info', 'low', 'moderate', 'high', 'critical']);

/** Runtime advisories at this level or above block. */
export const RUNTIME_BLOCK_LEVEL = 'high';

/** devDependency advisories that are new since the base block at this level or above. */
export const DEV_NEW_BLOCK_LEVEL = 'low';

/**
 * Directories with a package.json and a package-lock.json of their own that the gate audits: the
 * root, and the pinned tool installs (the MCPB CLI and the Claude Code CLI) that the build and the
 * checks run.
 */
export const AUDIT_PACKAGES = Object.freeze(['.', 'scripts/mcpb-tool', 'scripts/claude-cli']);

/** How many findings a row's note lists before it says how many more there are. */
const NOTE_LIMIT = 12;

/** True when `severity` is `level` or worse. Unknown severities count as the worst. */
export function severityAtLeast(severity, level) {
  const s = SEVERITIES.indexOf(severity);
  const l = SEVERITIES.indexOf(level);
  if (l === -1) throw new Error(`unknown severity level ${JSON.stringify(level)}`);
  return s === -1 || s >= l;
}

/**
 * @typedef {{ key: string, name: string, id: string, severity: string, title: string, url: string,
 *   nodes: string[] }} Advisory
 *   `key` identifies one advisory on one package (`<package> <advisory URL or id>`); `nodes` are the
 *   lockfile paths of the vulnerable installs
 */

/**
 * Parses the output of `npm audit --json` (report version 2, npm 7 and later) into the advisories
 * it lists, one per package and advisory. A report without advisories gives an empty list.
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
    throw new Error(`npm audit failed: ${e.summary || e.code || JSON.stringify(e)}`.trim());
  }
  if (
    !report ||
    typeof report !== 'object' ||
    report.auditReportVersion !== 2 ||
    !report.vulnerabilities ||
    typeof report.vulnerabilities !== 'object'
  ) {
    throw new Error('npm audit printed JSON that is not an audit report (auditReportVersion 2)');
  }
  /** @type {Map<string, Advisory>} */
  const advisories = new Map();
  for (const [pkgName, vuln] of Object.entries(report.vulnerabilities)) {
    const nodes = Array.isArray(vuln?.nodes) ? vuln.nodes.filter((n) => typeof n === 'string') : [];
    // String entries of `via` name the dependency a package is affected through; the advisory
    // itself is listed (as an object) under the package that has it.
    for (const via of Array.isArray(vuln?.via) ? vuln.via : []) {
      if (!via || typeof via !== 'object') continue;
      const name = typeof via.name === 'string' && via.name ? via.name : pkgName;
      const url = typeof via.url === 'string' ? via.url : '';
      const id = url ? (url.split('/').filter(Boolean).pop() ?? url) : String(via.source ?? via.title ?? '?');
      const key = `${name} ${url || id}`;
      const previous = advisories.get(key);
      advisories.set(key, {
        key,
        name,
        id,
        severity: typeof via.severity === 'string' ? via.severity : 'unknown',
        title: typeof via.title === 'string' ? via.title : '',
        url,
        nodes: [...new Set([...(previous?.nodes ?? []), ...nodes])].sort(),
      });
    }
  }
  return [...advisories.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/**
 * @typedef {{ state: 'same' } | { state: 'read', full: Advisory[] } | { state: 'absent' } |
 *   { state: 'unreadable', reason: string }} AuditBase
 *   `same`: the base has the same package.json and lockfile, so its report equals the current
 *   one; `read`: the base's lockfile was audited; `absent`: the base has no such package (every
 *   advisory is new); `unreadable`: the base could not be read or audited
 */

/**
 * @typedef {{ dir: string, runtime: Advisory[], full: Advisory[], base: AuditBase }} AuditedPackage
 *   `runtime` is the report of `npm audit --omit=dev`, `full` the report with devDependencies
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
    const runtimeByKey = new Map(runtime.map((a) => [a.key, a]));
    if (dir === '.') {
      for (const a of full) if (a.nodes.some((n) => shippedSet.has(n))) runtimeByKey.set(a.key, a);
    }
    for (const a of runtimeByKey.values()) {
      const shippedOnly = !runtime.some((r) => r.key === a.key);
      const where = shippedOnly ? 'runtime (inlined into the bundle)' : 'runtime';
      if (severityAtLeast(a.severity, RUNTIME_BLOCK_LEVEL))
        blocking.push({ dir, kind: 'runtime', advisory: a, why: `${where}, ${RUNTIME_BLOCK_LEVEL} or above` });
      else reported.push({ dir, kind: 'runtime', advisory: a, why: `${where}, below ${RUNTIME_BLOCK_LEVEL}` });
    }

    /** @type {Set<string> | null} */
    let baseKeys;
    let newWhy = 'devDependency, new since the base';
    if (base.state === 'same') baseKeys = new Set(full.map((a) => a.key));
    else if (base.state === 'read') baseKeys = new Set(base.full.map((a) => a.key));
    else if (base.state === 'absent') {
      baseKeys = new Set();
      newWhy = 'devDependency, the package is not on the base';
      baseNotes.push(`${dir}: not on the base, so every advisory is new`);
    } else {
      baseKeys = null;
      newWhy = 'devDependency, base unreadable so counted as new';
      baseNotes.push(`${dir}: base unreadable (${base.reason}), so every devDependency advisory counts as new`);
    }
    for (const a of full) {
      if (runtimeByKey.has(a.key)) continue;
      const isNew = baseKeys === null || !baseKeys.has(a.key);
      if (isNew && severityAtLeast(a.severity, DEV_NEW_BLOCK_LEVEL))
        blocking.push({ dir, kind: 'dev', advisory: a, why: newWhy });
      else
        reported.push({
          dir,
          kind: 'dev',
          advisory: a,
          why: isNew ? `${newWhy}, below ${DEV_NEW_BLOCK_LEVEL}` : 'devDependency, already on the base',
        });
    }
  }
  return { blocking, reported, baseNotes };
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
    if (!severityAtLeast(group.worst, advisory.severity)) group.worst = advisory.severity;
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
 *   devDependencies were compared with
 * @returns {{ result: 'PASS' | 'FAIL', note: string }}
 */
export function auditRow({ blocking, reported, baseNotes }, { packages, base }) {
  const scope =
    `audited ${packages.join(', ')}; runtime (--omit=dev, plus the packages inlined into the bundle) blocks at ` +
    `${RUNTIME_BLOCK_LEVEL} or above; devDependencies block only on advisories new since ${base}`;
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
