// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// The npm audit gate (scripts/lib/audit.mjs) on planted `npm audit --json` reports: runtime
// advisories at high block, everything else (runtime below high, devDependencies, the tool
// packages) blocks only when it is new since the base, and a base that cannot be read fails closed.

import { describe, expect, it } from 'vitest';

import {
  AUDIT_PACKAGES,
  AUDIT_REGISTRY,
  DEV_NEW_BLOCK_LEVEL,
  RUNTIME_BLOCK_LEVEL,
  SHIPPING_PACKAGE,
  auditArgs,
  auditPackages,
  auditRow,
  auditVerdict,
  lockfileProblems,
  parseAuditReport,
  parseAuditRun,
  readAuditBase,
  severityAtLeast,
  shippedLockPaths,
} from '../../scripts/lib/audit.mjs';

interface Via {
  name: string;
  severity?: string;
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
const ZOD_HIGH = parseAuditReport(
  report({ zod: { via: [{ name: 'zod', severity: 'high', ghsa: 'GHSA-zzzz-zzzz-zzzz' }] } }),
);
const ZOD_MODERATE = parseAuditReport(
  report({ zod: { via: [{ name: 'zod', severity: 'moderate', ghsa: 'GHSA-zzzz-mmmm-zzzz' }] } }),
);
const TMP_MODERATE = parseAuditReport(
  report({ tmp: { via: [{ name: 'tmp', severity: 'moderate', ghsa: 'GHSA-tttt-mmmm-tttt' }] } }),
);
const ZOD_INFO = parseAuditReport(
  report({ zod: { via: [{ name: 'zod', severity: 'info', ghsa: 'GHSA-zzzz-iiii-zzzz' }] } }),
);
const SHIPPED = { shipped: ['node_modules/zod', 'node_modules/@modelcontextprotocol/server'] };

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
    expect(SHIPPING_PACKAGE).toBe('.');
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
    // What npm 10 and 11 print when the registry cannot be reached.
    expect(() =>
      parseAuditReport(
        JSON.stringify({ message: 'request to the registry failed', error: { summary: '', detail: '' } }),
      ),
    ).toThrow(/npm audit failed: request to the registry failed/);
  });

  it('keeps the worst severity when an advisory is listed twice', () => {
    for (const severities of [
      ['high', 'low'],
      ['low', 'high'],
    ]) {
      const advisories = parseAuditReport(
        report({ ws: { via: severities.map((severity) => ({ name: 'ws', severity, ghsa: 'GHSA-aaaa-bbbb-cccc' })) } }),
      );
      expect(advisories.map((a) => a.severity)).toEqual(['high']);
    }
  });
});

describe('parseAuditReport and parseAuditRun on malformed reports', () => {
  const withVulnerabilities = (vulnerabilities: unknown) => JSON.stringify({ auditReportVersion: 2, vulnerabilities });

  it('refuses a list of vulnerabilities and an entry that is not an object', () => {
    expect(() => parseAuditReport(withVulnerabilities([]))).toThrow(/not an audit report/);
    expect(() => parseAuditReport(withVulnerabilities({ x: null }))).toThrow(/entry for x that is not an object/);
  });

  // Each entry sits next to one that parses, so skipping it would leave a report that looks complete.
  it('refuses an entry that cannot be judged instead of skipping it', () => {
    const url = 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc';
    const good = { nodes: ['node_modules/ws'], via: [{ name: 'ws', severity: 'high', url }] };
    const refuse = (zod: unknown) => expect(() => parseAuditReport(withVulnerabilities({ ws: good, zod })));
    const via = [{ name: 'zod', severity: 'high', url }];
    for (const nodes of [undefined, [], 'node_modules/zod', [1], ['']]) {
      refuse({ nodes, via }).toThrow(/entry for zod without the paths of its installs/);
    }
    for (const causes of [undefined, [], 'ws']) {
      refuse({ nodes: ['node_modules/zod'], via: causes }).toThrow(/entry for zod without its advisories/);
    }
    for (const cause of ['not-listed', null, 7]) {
      refuse({ nodes: ['node_modules/zod'], via: [cause] }).toThrow(/zod as affected through .* does not list/);
    }
    refuse({ nodes: ['node_modules/zod'], via: [{ name: 'zod', severity: 'high' }] }).toThrow(
      /advisory for zod without a URL or an id/,
    );
    refuse({ nodes: ['node_modules/zod'], via: ['ws'] }).not.toThrow();
    refuse({ nodes: ['node_modules/zod'], via: [{ name: 'zod', severity: 'high', source: 42 }] }).not.toThrow();
  });

  it('a failing run whose report lists no advisory throws; the status is ignored otherwise', () => {
    expect(() => parseAuditRun({ status: 1, stdout: report({}) })).toThrow(/exited with 1 but .* no advisory/);
    expect(() => parseAuditRun({ status: null, stdout: report({}) })).toThrow(/no exit status/);
    expect(parseAuditRun({ status: 0, stdout: report({}) })).toEqual([]);
    const found = report({ ws: { via: [{ name: 'ws', severity: 'high', ghsa: 'GHSA-aaaa-bbbb-cccc' }] } });
    expect(parseAuditRun({ status: 1, stdout: found })).toEqual(WS_HIGH);
  });
});

describe('auditArgs', () => {
  it('fixes the scope and the registry instead of leaving them to the npm configuration', () => {
    expect(AUDIT_REGISTRY).toBe('https://registry.npmjs.org/');
    const full = auditArgs({ omitDev: false });
    expect(full).toContain('--include=dev');
    expect(full).not.toContain('--omit=dev');
    const runtime = auditArgs({ omitDev: true });
    expect(runtime).toContain('--omit=dev');
    expect(runtime).not.toContain('--include=dev');
    for (const args of [full, runtime]) {
      expect(args).toEqual(
        expect.arrayContaining([
          '--offline=false',
          '--registry=https://registry.npmjs.org/',
          '--package-lock-only',
          '--include=optional',
          '--include=peer',
        ]),
      );
    }
  });
});

describe('lockfileProblems', () => {
  it('accepts the audited packages and refuses a lockfile the gate would not judge', () => {
    const audited = AUDIT_PACKAGES.map((dir) => (dir === '.' ? 'package-lock.json' : `${dir}/package-lock.json`));
    expect(lockfileProblems([...audited, 'package.json', 'docs/package-lock.json.md'])).toEqual([]);
    expect(lockfileProblems([...audited, 'scripts/new-tool/package-lock.json'])).toEqual([
      'scripts/new-tool/package-lock.json is not audited; add scripts/new-tool to AUDIT_PACKAGES in scripts/lib/audit.mjs',
    ]);
    for (const file of ['npm-shrinkwrap.json', 'scripts/mcpb-tool/npm-shrinkwrap.json']) {
      expect(lockfileProblems([...audited, file])).toEqual([expect.stringContaining(`${file}: npm audits it instead`)]);
    }
  });
});

describe('shippedLockPaths', () => {
  const lock = { packages: { '': {}, 'node_modules/zod': {}, 'node_modules/@modelcontextprotocol/server': {} } };

  it('returns the inlined packages that the lockfile lists', () => {
    expect(shippedLockPaths(SHIPPED.shipped, lock)).toEqual(SHIPPED.shipped);
  });

  it('refuses a path the lockfile does not list, and a bundle that inlines nothing', () => {
    // The bundle resolved node_modules in a parent directory: no advisory would ever match it.
    expect(() => shippedLockPaths(['../node_modules/zod', 'node_modules/zod'], lock)).toThrow(
      /inlines \.\.\/node_modules\/zod, which package-lock\.json does not list/,
    );
    expect(() => shippedLockPaths(['node_modules/zod'], {})).toThrow(/does not list/);
    expect(() => shippedLockPaths([], lock)).toThrow(/inlines no package/);
  });
});

describe('auditVerdict', () => {
  it('a runtime advisory at high blocks, wherever the base stands', () => {
    const verdict = auditVerdict([{ dir: '.', runtime: WS_HIGH, full: WS_HIGH, base: { state: 'same' } }]);
    expect(verdict.blocking.map((f) => [f.dir, f.kind, f.why])).toEqual([['.', 'runtime', 'runtime, high or above']]);
    const row = auditRow(verdict, { packages: ['.'], base: 'origin/dev' });
    expect(row.result).toBe('FAIL');
    expect(row.note).toContain('blocking (1): ws high GHSA-aaaa-bbbb-cccc');
  });

  it('a runtime advisory below high that the base already has is only reported', () => {
    const verdict = auditVerdict([{ dir: '.', runtime: ZOD_MODERATE, full: ZOD_MODERATE, base: { state: 'same' } }]);
    expect(verdict.blocking).toEqual([]);
    expect(verdict.reported.map((f) => [f.kind, f.why])).toEqual([
      ['runtime', 'runtime, below high, already on the base'],
    ]);
  });

  it('a runtime advisory below high that is new since the base blocks', () => {
    const verdict = auditVerdict([
      { dir: '.', runtime: ZOD_MODERATE, full: ZOD_MODERATE, base: { state: 'read', full: EMPTY } },
    ]);
    expect(verdict.blocking.map((f) => [f.kind, f.why])).toEqual([['runtime', 'runtime, new since the base']]);
  });

  it('an inlined package with a new advisory below high blocks; one the base has is only reported', () => {
    const newOne = auditVerdict(
      [{ dir: '.', runtime: EMPTY, full: ZOD_MODERATE, base: { state: 'read', full: EMPTY } }],
      SHIPPED,
    );
    expect(newOne.blocking.map((f) => [f.kind, f.why])).toEqual([
      ['runtime', 'runtime (inlined into the bundle), new since the base'],
    ]);
    const existing = auditVerdict(
      [{ dir: '.', runtime: EMPTY, full: ZOD_MODERATE, base: { state: 'read', full: ZOD_MODERATE } }],
      SHIPPED,
    );
    expect(existing.blocking).toEqual([]);
    expect(existing.reported.map((f) => [f.kind, f.why])).toEqual([
      ['runtime', 'runtime (inlined into the bundle), below high, already on the base'],
    ]);
    // An inlined package is never held more loosely than a devDependency.
    const unreadable = auditVerdict(
      [{ dir: '.', runtime: EMPTY, full: ZOD_MODERATE, base: { state: 'unreadable', reason: 'x' } }],
      SHIPPED,
    );
    expect(unreadable.blocking.map((f) => f.why)).toEqual([
      'runtime (inlined into the bundle), base unreadable so counted as new',
    ]);
  });

  it('a tool package is build tooling: its advisories block only when new, at any severity', () => {
    // An existing high in the tool package (what a one-advisory security update leaves behind) is
    // only reported, even though npm lists it under --omit=dev there.
    const fixedOne = auditVerdict([
      {
        dir: 'scripts/mcpb-tool',
        runtime: ZOD_HIGH,
        full: ZOD_HIGH,
        base: { state: 'read', full: [...FORGE_HIGH, ...ZOD_HIGH] },
      },
    ]);
    expect(fixedOne.blocking).toEqual([]);
    expect(fixedOne.reported.map((f) => [f.kind, f.why])).toEqual([['dev', 'build tool, already on the base']]);
    expect(auditRow(fixedOne, { packages: ['scripts/mcpb-tool'], base: 'origin/dev' }).result).toBe('PASS');

    const newModerate = auditVerdict([
      { dir: 'scripts/mcpb-tool', runtime: TMP_MODERATE, full: TMP_MODERATE, base: { state: 'read', full: EMPTY } },
    ]);
    expect(newModerate.blocking.map((f) => [f.dir, f.kind, f.why])).toEqual([
      ['scripts/mcpb-tool', 'dev', 'build tool, new since the base'],
    ]);
    const row = auditRow(newModerate, { packages: ['scripts/mcpb-tool'], base: 'origin/dev' });
    expect(row.result).toBe('FAIL');
    expect(row.note).toContain('scripts/mcpb-tool: tmp moderate GHSA-tttt-mmmm-tttt');

    const existingModerate = auditVerdict([
      { dir: 'scripts/mcpb-tool', runtime: TMP_MODERATE, full: TMP_MODERATE, base: { state: 'same' } },
    ]);
    expect(existingModerate.blocking).toEqual([]);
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

  it('a new advisory below low (info) is only reported, for a devDependency and an inlined package', () => {
    for (const [options, where] of [
      [{}, 'devDependency'],
      [SHIPPED, 'runtime (inlined into the bundle)'],
    ] as const) {
      const verdict = auditVerdict(
        [{ dir: '.', runtime: EMPTY, full: ZOD_INFO, base: { state: 'read', full: EMPTY } }],
        options,
      );
      expect(verdict.blocking).toEqual([]);
      expect(verdict.reported.map((f) => f.why)).toEqual([`${where}, new since the base, below low`]);
    }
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
    // Without any advisory there is nothing to count as new: the row passes and still says so.
    const clean = auditRow(
      auditVerdict([{ dir: '.', runtime: EMPTY, full: EMPTY, base: { state: 'unreadable', reason: 'no merge base' } }]),
      { packages: ['.'], base: 'origin/dev' },
    );
    expect(clean.result).toBe('PASS');
    expect(clean.note).toContain('base unreadable (no merge base)');
  });

  it('a package that the base does not have counts every advisory as new', () => {
    const verdict = auditVerdict([
      { dir: 'scripts/new-tool', runtime: EMPTY, full: WS_HIGH, base: { state: 'absent' } },
    ]);
    expect(verdict.blocking.map((f) => f.why)).toEqual(['build tool, the package is not on the base']);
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
    expect(verdict.reported.map((f) => f.kind)).toEqual(['dev']);
  });

  it('an advisory without a severity counts as the worst and the row still renders', () => {
    const unknown = parseAuditReport(report({ foo: { via: [{ name: 'foo', ghsa: 'GHSA-uuuu-uuuu-uuuu' }] } }));
    expect(unknown[0]?.severity).toBe('unknown');
    const reportedOnly = auditVerdict([
      { dir: '.', runtime: EMPTY, full: [...WS_HIGH, ...unknown], base: { state: 'same' } },
    ]);
    expect(reportedOnly.blocking).toEqual([]);
    const row = auditRow(reportedOnly, { packages: ['.'], base: 'origin/dev' });
    expect(row.result).toBe('PASS');
    expect(row.note).toContain('foo (1 advisory, worst unknown)');
    // The unknown one sorts first, so the known one is compared against it.
    const grouped = parseAuditReport(
      report({
        foo: {
          via: [
            { name: 'foo', ghsa: 'GHSA-aaaa-uuuu-uuuu' },
            { name: 'foo', severity: 'critical', ghsa: 'GHSA-cccc-cccc-cccc' },
          ],
        },
      }),
    );
    const groupedRow = auditRow(auditVerdict([{ dir: '.', runtime: EMPTY, full: grouped, base: { state: 'same' } }]), {
      packages: ['.'],
      base: 'origin/dev',
    });
    expect(groupedRow.note).toContain('foo (2 advisories, worst unknown)');
    const newUnknown = auditVerdict([
      { dir: '.', runtime: EMPTY, full: unknown, base: { state: 'read', full: EMPTY } },
    ]);
    expect(newUnknown.blocking).toHaveLength(1);
  });

  it('a clean run passes and says what it checked', () => {
    const verdict = auditVerdict(
      AUDIT_PACKAGES.map((dir) => ({ dir, runtime: EMPTY, full: EMPTY, base: { state: 'same' } })),
    );
    const row = auditRow(verdict, { packages: [...AUDIT_PACKAGES], base: 'origin/dev' });
    expect(row.result).toBe('PASS');
    expect(row.note).toContain('nothing else reported');
    expect(row.note).toContain('blocks only on advisories new since origin/dev');
  });
});

describe('auditPackages', () => {
  const zod = report({
    zod: { via: [{ name: 'zod', severity: 'high', ghsa: 'GHSA-zzzz' }], nodes: ['node_modules/zod'] },
  });
  const clean = report({});

  it('passes the inlined packages on: a high advisory the base has on one of them blocks', async () => {
    const run = (shipped: string[]) =>
      auditPackages({
        shipped,
        report: (dir, { omitDev }) => parseAuditReport(dir === SHIPPING_PACKAGE && !omitDev ? zod : clean),
        readBase: () => ({ state: 'same' }),
      });
    expect((await run(['node_modules/zod'])).blocking.map((f) => [f.dir, f.kind])).toEqual([['.', 'runtime']]);
    expect((await run(['node_modules/other'])).blocking).toEqual([]);
    await expect(run([])).rejects.toThrow('cannot tell what is runtime');
  });

  it('reads the runtime report of the root only, and the full report and the base of every package', async () => {
    const reads: string[] = [];
    const bases: string[] = [];
    await auditPackages({
      shipped: ['node_modules/zod'],
      report: (dir, { omitDev }) => {
        reads.push(`${dir} ${omitDev ? 'runtime' : 'full'}`);
        return [];
      },
      readBase: (dir) => {
        bases.push(dir);
        return { state: 'same' };
      },
    });
    expect(reads.sort()).toEqual([`${SHIPPING_PACKAGE} runtime`, ...AUDIT_PACKAGES.map((d) => `${d} full`)].sort());
    expect(bases).toEqual([...AUDIT_PACKAGES]);
  });

  it('uses the runtime report of the root: a high advisory only that report lists blocks', async () => {
    const verdict = await auditPackages({
      shipped: ['node_modules/other'],
      report: (dir, { omitDev }) => parseAuditReport(dir === SHIPPING_PACKAGE && omitDev ? zod : clean),
      readBase: () => ({ state: 'same' }),
    });
    expect(verdict.blocking).toHaveLength(1);
  });

  it('takes "new" from the base of the same package', async () => {
    const tool = AUDIT_PACKAGES.find((d) => d !== SHIPPING_PACKAGE);
    const verdict = await auditPackages({
      shipped: ['node_modules/other'],
      report: (_dir, { omitDev }) => parseAuditReport(omitDev ? clean : zod),
      readBase: (dir) => (dir === tool ? { state: 'absent' } : { state: 'same' }),
    });
    expect(verdict.blocking.map((f) => f.dir)).toEqual([tool]);
  });
});

describe('readAuditBase', () => {
  type Io = Parameters<typeof readAuditBase>[2];
  const files: Record<string, string> = {
    'scripts/mcpb-tool/package.json': 'base-pkg',
    'scripts/mcpb-tool/package-lock.json': 'base-lock',
  };
  function io(over: Partial<Io> = {}): Io & { audited: { name: string; content: unknown }[][] } {
    const audited: { name: string; content: unknown }[][] = [];
    return {
      audited,
      exists: (rel) => rel in files,
      baseBlob: (rel) => `blob:${files[rel] ?? ''}`,
      workBlob: (rel) => `blob:${files[rel] ?? ''}`,
      show: (rel) => files[rel] ?? '',
      audit: (given) => {
        audited.push(given);
        return WS_HIGH;
      },
      ...over,
    };
  }

  it('the same package.json and lockfile give "same" without auditing the base', async () => {
    const fake = io();
    expect(await readAuditBase('abc', 'scripts/mcpb-tool', fake)).toEqual({ state: 'same' });
    expect(fake.audited).toEqual([]);
  });

  it('a changed lockfile audits the base files under their own names', async () => {
    const fake = io({
      workBlob: (rel) => (rel.endsWith('package-lock.json') ? 'blob:changed' : `blob:${files[rel] ?? ''}`),
    });
    expect(await readAuditBase('abc', 'scripts/mcpb-tool', fake)).toEqual({ state: 'read', full: WS_HIGH });
    expect(fake.audited).toEqual([
      [
        { name: 'package.json', content: 'base-pkg' },
        { name: 'package-lock.json', content: 'base-lock' },
      ],
    ]);
  });

  it('a package the base lacks (either file missing) is "absent"', async () => {
    expect(await readAuditBase('abc', 'scripts/new-tool', io())).toEqual({ state: 'absent' });
    const noLock = io({ exists: (rel) => rel === 'scripts/mcpb-tool/package.json' });
    expect(await readAuditBase('abc', 'scripts/mcpb-tool', noLock)).toEqual({ state: 'absent' });
  });

  it('the root package reads files at the repository root', async () => {
    const seen: string[] = [];
    await readAuditBase('abc', '.', io({ exists: (rel) => (seen.push(rel), false) }));
    expect(seen).toEqual(['package.json']);
  });

  it('no merge base, a failing git call or a failing audit is "unreadable" with the reason', async () => {
    expect(await readAuditBase(new Error('no merge base with origin/dev'), '.', io())).toEqual({
      state: 'unreadable',
      reason: 'no merge base with origin/dev',
    });
    const gitFails = io({
      baseBlob: () => {
        throw new Error('git rev-parse failed');
      },
    });
    expect(await readAuditBase('abc', 'scripts/mcpb-tool', gitFails)).toEqual({
      state: 'unreadable',
      reason: 'git rev-parse failed',
    });
    const auditFails = io({
      workBlob: () => 'blob:changed',
      audit: () => Promise.reject(new Error('npm audit failed: ENOLOCK')),
    });
    expect(await readAuditBase('abc', 'scripts/mcpb-tool', auditFails)).toEqual({
      state: 'unreadable',
      reason: 'npm audit failed: ENOLOCK',
    });
  });
});
