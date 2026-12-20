// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// The npm audit gate (scripts/lib/audit.mjs) on planted `npm audit --json` reports: runtime
// advisories block, devDependency advisories block only when they are new since the base, and a
// base that cannot be read fails closed.

import { describe, expect, it } from 'vitest';

import {
  AUDIT_PACKAGES,
  DEV_NEW_BLOCK_LEVEL,
  RUNTIME_BLOCK_LEVEL,
  auditRow,
  auditVerdict,
  parseAuditReport,
  severityAtLeast,
} from '../../scripts/lib/audit.mjs';

interface Via {
  name: string;
  severity: string;
  ghsa: string;
  title?: string;
}

/** A report in the shape `npm audit --json` prints (auditReportVersion 2). */
function report(vulns: Record<string, { via: (Via | string)[]; nodes?: string[] }>): string {
  const vulnerabilities: Record<string, unknown> = {};
  for (const [name, { via, nodes }] of Object.entries(vulns)) {
    vulnerabilities[name] = {
      name,
      severity: 'high',
      isDirect: false,
      via: via.map((v) =>
        typeof v === 'string'
          ? v
          : {
              source: 1000000 + v.ghsa.length,
              name: v.name,
              dependency: v.name,
              title: v.title ?? `${v.name} advisory`,
              url: `https://github.com/advisories/${v.ghsa}`,
              severity: v.severity,
              range: '<9.9.9',
            },
      ),
      effects: [],
      range: '<9.9.9',
      nodes: nodes ?? [`node_modules/${name}`],
      fixAvailable: true,
    };
  }
  return JSON.stringify({ auditReportVersion: 2, vulnerabilities, metadata: {} });
}

const EMPTY = parseAuditReport(report({}));
const WS_HIGH = parseAuditReport(
  report({ ws: { via: [{ name: 'ws', severity: 'high', ghsa: 'GHSA-aaaa-bbbb-cccc' }] } }),
);
const FORGE_HIGH = parseAuditReport(
  report({ 'node-forge': { via: [{ name: 'node-forge', severity: 'high', ghsa: 'GHSA-ffff-0000-1111' }] } }),
);

describe('severityAtLeast', () => {
  it('orders npm severities and treats an unknown one as the worst', () => {
    expect(severityAtLeast('critical', 'high')).toBe(true);
    expect(severityAtLeast('high', 'high')).toBe(true);
    expect(severityAtLeast('moderate', 'high')).toBe(false);
    expect(severityAtLeast('info', 'low')).toBe(false);
    expect(severityAtLeast('something-new', 'critical')).toBe(true);
    expect(() => severityAtLeast('high', 'severe')).toThrow(/unknown severity level/);
  });

  it('blocks runtime at high and new devDependency advisories at any real severity', () => {
    expect(RUNTIME_BLOCK_LEVEL).toBe('high');
    expect(DEV_NEW_BLOCK_LEVEL).toBe('low');
    expect(AUDIT_PACKAGES).toEqual(['.', 'scripts/mcpb-tool', 'scripts/claude-cli']);
  });
});

describe('parseAuditReport', () => {
  it('lists each advisory once per package, from the object entries of `via` only', () => {
    const advisories = parseAuditReport(
      report({
        eslint: { via: ['minimatch'] },
        minimatch: {
          via: [
            { name: 'minimatch', severity: 'high', ghsa: 'GHSA-1111-2222-3333' },
            { name: 'minimatch', severity: 'moderate', ghsa: 'GHSA-4444-5555-6666' },
          ],
          nodes: ['node_modules/minimatch', 'node_modules/glob/node_modules/minimatch'],
        },
      }),
    );
    expect(advisories.map((a) => [a.name, a.id, a.severity])).toEqual([
      ['minimatch', 'GHSA-1111-2222-3333', 'high'],
      ['minimatch', 'GHSA-4444-5555-6666', 'moderate'],
    ]);
    expect(advisories[0]?.nodes).toEqual(['node_modules/glob/node_modules/minimatch', 'node_modules/minimatch']);
  });

  it('gives an empty list for a clean report', () => {
    expect(EMPTY).toEqual([]);
  });

  it('refuses output that is not a version 2 report, and npm errors', () => {
    expect(() => parseAuditReport('')).toThrow(/did not print a JSON report/);
    expect(() => parseAuditReport('{"auditReportVersion":1,"advisories":{}}')).toThrow(/not an audit report/);
    expect(() =>
      parseAuditReport(JSON.stringify({ error: { code: 'ENOLOCK', summary: 'This command requires a lockfile' } })),
    ).toThrow(/npm audit failed: This command requires a lockfile/);
  });
});

describe('auditVerdict', () => {
  it('a runtime advisory at high blocks, wherever the base stands', () => {
    const verdict = auditVerdict([
      { dir: 'scripts/mcpb-tool', runtime: FORGE_HIGH, full: FORGE_HIGH, base: { state: 'same' } },
    ]);
    expect(verdict.blocking.map((f) => [f.dir, f.kind, f.advisory.name])).toEqual([
      ['scripts/mcpb-tool', 'runtime', 'node-forge'],
    ]);
    const row = auditRow(verdict, { packages: ['scripts/mcpb-tool'], base: 'origin/dev' });
    expect(row.result).toBe('FAIL');
    expect(row.note).toContain('scripts/mcpb-tool: node-forge high GHSA-ffff-0000-1111');
  });

  it('a runtime advisory below high is only reported', () => {
    const low = parseAuditReport(
      report({ 'node-forge': { via: [{ name: 'node-forge', severity: 'moderate', ghsa: 'GHSA-ffff-2222-3333' }] } }),
    );
    const verdict = auditVerdict([{ dir: 'scripts/mcpb-tool', runtime: low, full: low, base: { state: 'same' } }]);
    expect(verdict.blocking).toEqual([]);
    expect(verdict.reported.map((f) => f.why)).toEqual(['runtime, below high']);
  });

  it('a devDependency advisory the base already has is only reported', () => {
    const verdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: WS_HIGH, base: { state: 'read', full: WS_HIGH } }]);
    expect(verdict.blocking).toEqual([]);
    expect(verdict.reported.map((f) => [f.kind, f.why])).toEqual([['dev', 'devDependency, already on the base']]);
    const row = auditRow(verdict, { packages: ['.'], base: 'origin/dev' });
    expect(row.result).toBe('PASS');
    expect(row.note).toContain('reported only, not blocking (1): ws (1 advisory, worst high)');
  });

  it('an unchanged lockfile (base state "same") reports existing devDependency advisories without blocking', () => {
    const verdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: WS_HIGH, base: { state: 'same' } }]);
    expect(verdict.blocking).toEqual([]);
    expect(verdict.reported).toHaveLength(1);
  });

  it('a devDependency advisory that is new since the base blocks, even below high', () => {
    const lowNew = parseAuditReport(
      report({
        ws: { via: [{ name: 'ws', severity: 'high', ghsa: 'GHSA-aaaa-bbbb-cccc' }] },
        semver: { via: [{ name: 'semver', severity: 'low', ghsa: 'GHSA-9999-8888-7777' }] },
      }),
    );
    const verdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: lowNew, base: { state: 'read', full: WS_HIGH } }]);
    expect(verdict.blocking.map((f) => [f.advisory.name, f.why])).toEqual([
      ['semver', 'devDependency, new since the base'],
    ]);
    expect(verdict.reported.map((f) => f.advisory.name)).toEqual(['ws']);
    expect(auditRow(verdict, { packages: ['.'], base: 'origin/dev' }).result).toBe('FAIL');
  });

  it('another advisory on a package the base already flags counts as new', () => {
    const base = parseAuditReport(
      report({ ws: { via: [{ name: 'ws', severity: 'high', ghsa: 'GHSA-aaaa-bbbb-cccc' }] } }),
    );
    const head = parseAuditReport(
      report({ ws: { via: [{ name: 'ws', severity: 'high', ghsa: 'GHSA-dddd-eeee-ffff' }] } }),
    );
    const verdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: head, base: { state: 'read', full: base } }]);
    expect(verdict.blocking.map((f) => f.advisory.id)).toEqual(['GHSA-dddd-eeee-ffff']);
  });

  it('a base that cannot be read counts every devDependency advisory as new and says why', () => {
    const verdict = auditVerdict([
      {
        dir: '.',
        runtime: EMPTY,
        full: WS_HIGH,
        base: { state: 'unreadable', reason: 'no merge base with origin/dev' },
      },
    ]);
    expect(verdict.blocking.map((f) => [f.advisory.name, f.why])).toEqual([
      ['ws', 'devDependency, base unreadable so counted as new'],
    ]);
    const row = auditRow(verdict, { packages: ['.'], base: 'origin/dev' });
    expect(row.result).toBe('FAIL');
    expect(row.note).toContain('base unreadable (no merge base with origin/dev)');
  });

  it('a package that the base does not have counts every advisory as new', () => {
    const verdict = auditVerdict([
      { dir: 'scripts/new-tool', runtime: EMPTY, full: WS_HIGH, base: { state: 'absent' } },
    ]);
    expect(verdict.blocking.map((f) => f.why)).toEqual(['devDependency, the package is not on the base']);
    expect(verdict.baseNotes).toEqual(['scripts/new-tool: not on the base, so every advisory is new']);
  });

  it('a devDependency inlined into the bundle is runtime and blocks at high even when the base has it', () => {
    const zod = parseAuditReport(
      report({ zod: { via: [{ name: 'zod', severity: 'high', ghsa: 'GHSA-zzzz-zzzz-zzzz' }] } }),
    );
    const verdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: zod, base: { state: 'read', full: zod } }], {
      shipped: ['node_modules/zod', 'node_modules/@modelcontextprotocol/server'],
    });
    expect(verdict.blocking.map((f) => [f.kind, f.why])).toEqual([
      ['runtime', 'runtime (inlined into the bundle), high or above'],
    ]);
    // A nested copy that the bundle does not use stays a devDependency.
    const nested = parseAuditReport(
      report({
        zod: {
          via: [{ name: 'zod', severity: 'high', ghsa: 'GHSA-zzzz-zzzz-zzzz' }],
          nodes: ['node_modules/some-tool/node_modules/zod'],
        },
      }),
    );
    const nestedVerdict = auditVerdict([{ dir: '.', runtime: EMPTY, full: nested, base: { state: 'same' } }], {
      shipped: ['node_modules/zod'],
    });
    expect(nestedVerdict.blocking).toEqual([]);
    expect(nestedVerdict.reported.map((f) => f.kind)).toEqual(['dev']);
  });

  it('the bundle only counts for the root package', () => {
    const verdict = auditVerdict(
      [{ dir: 'scripts/claude-cli', runtime: EMPTY, full: WS_HIGH, base: { state: 'same' } }],
      { shipped: ['node_modules/ws'] },
    );
    expect(verdict.blocking).toEqual([]);
  });

  it('a clean run passes and says what it checked', () => {
    const verdict = auditVerdict(
      AUDIT_PACKAGES.map((dir) => ({ dir, runtime: EMPTY, full: EMPTY, base: { state: 'same' } })),
    );
    const row = auditRow(verdict, { packages: [...AUDIT_PACKAGES], base: 'origin/dev' });
    expect(row.result).toBe('PASS');
    expect(row.note).toContain('nothing else reported');
    expect(row.note).toContain('devDependencies block only on advisories new since origin/dev');
  });
});
