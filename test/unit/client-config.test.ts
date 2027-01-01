// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { CLIENTS, formatClientConfig, isClientName, type ClientConfigDeps } from '../../src/cli/client-config.js';

const WIN: ClientConfigDeps = {
  env: { OPENTUNE_MCP_OPENTUNE_PATH: String.raw`C:\Users\user\Apps\OpenTune\OpenTune.exe` },
  platform: 'win32',
  home: String.raw`C:\Users\user`,
  execPath: String.raw`C:\Program Files\nodejs\node.exe`,
  version: '1.2.3',
  fullPaths: false,
};
const MAC_NVM: ClientConfigDeps = {
  env: { OPENTUNE_MCP_OPENTUNE_PATH: '/Applications/OpenTune.app/Contents/MacOS/OpenTune' },
  platform: 'darwin',
  home: '/Users/user',
  execPath: '/Users/user/.nvm/versions/node/v22.12.0/bin/node',
  version: '1.2.3',
  fullPaths: false,
};
const LINUX_UNSET: ClientConfigDeps = {
  env: {},
  platform: 'linux',
  home: '/home/user',
  execPath: '/usr/bin/node',
  version: '1.2.3',
  fullPaths: false,
};

const golden = (name: string) => `../golden/client-config/${name}.txt`;

describe('formatClientConfig (golden snippets)', () => {
  it.each([
    ['claude-code-win32', 'claude-code', WIN],
    ['claude-code-linux-unset', 'claude-code', LINUX_UNSET],
    ['claude-code-darwin-nvm', 'claude-code', MAC_NVM],
    ['claude-desktop-win32', 'claude-desktop', WIN],
    ['claude-desktop-darwin-nvm', 'claude-desktop', MAC_NVM],
    ['claude-desktop-linux-unset', 'claude-desktop', LINUX_UNSET],
    ['cursor-win32', 'cursor', WIN],
    ['cursor-darwin-nvm', 'cursor', MAC_NVM],
    ['cursor-darwin-nvm-full-paths', 'cursor', { ...MAC_NVM, fullPaths: true }],
    ['cursor-linux-unset', 'cursor', LINUX_UNSET],
    ['codex-win32', 'codex', WIN],
    ['codex-darwin-nvm', 'codex', MAC_NVM],
    ['codex-linux-unset', 'codex', LINUX_UNSET],
    ['agy-win32', 'agy', WIN],
    ['agy-linux-unset', 'agy', LINUX_UNSET],
    ['dsh-win32', 'dsh', WIN],
    ['dsh-linux-unset', 'dsh', LINUX_UNSET],
    ['workbuddy-win32', 'workbuddy', WIN],
    ['workbuddy-darwin-nvm', 'workbuddy', MAC_NVM],
  ] as const)('%s', async (name, client, deps) => {
    await expect(formatClientConfig(client, deps)).toMatchFileSnapshot(golden(name));
  });
});

describe('formatClientConfig', () => {
  it('knows the seven clients', () => {
    expect(CLIENTS).toEqual(['claude-code', 'claude-desktop', 'cursor', 'codex', 'agy', 'dsh', 'workbuddy']);
    expect(isClientName('cursor')).toBe(true);
    expect(isClientName('vscode')).toBe(false);
  });

  it('hides the home directory unless full paths are asked for', () => {
    const hidden = formatClientConfig('cursor', MAC_NVM);
    expect(hidden).not.toContain('/Users/user');
    expect(hidden).toContain('~/.nvm/versions/node/v22.12.0/bin/npx');
    const full = formatClientConfig('cursor', { ...MAC_NVM, fullPaths: true });
    expect(full).toContain('/Users/user/.nvm/versions/node/v22.12.0/bin/npx');
    expect(full).not.toContain('Paths are shown with ~');
  });

  it('gives a macOS GUI client the absolute npx of a version-managed node, and Claude Code plain npx', () => {
    const cursor = formatClientConfig('cursor', MAC_NVM);
    expect(cursor).toContain('"command": "~/.nvm/versions/node/v22.12.0/bin/npx"');
    expect(cursor).toContain('"PATH": "~/.nvm/versions/node/v22.12.0/bin:');
    expect(formatClientConfig('claude-code', MAC_NVM)).toContain('-- npx -y @synchain/opentune-mcp');
  });

  it('gives an absolute npx to any macOS node outside /usr/bin and /usr/local/bin, Homebrew on Apple Silicon included', () => {
    const text = formatClientConfig('cursor', { ...MAC_NVM, execPath: '/opt/homebrew/bin/node' });
    expect(text).toContain('"command": "/opt/homebrew/bin/npx"');
    expect(text).toContain('"PATH": "/opt/homebrew/bin:');
  });

  it('leaves a system node as plain npx on macOS', () => {
    for (const execPath of ['/usr/local/bin/node', '/usr/bin/node']) {
      const text = formatClientConfig('cursor', { ...MAC_NVM, execPath });
      expect(text).toContain('"command": "npx"');
      expect(text).not.toContain('"PATH"');
    }
  });

  it('shows real paths in the Claude Code command, which is run as printed', () => {
    const text = formatClientConfig('claude-code', {
      ...MAC_NVM,
      env: { OPENTUNE_MCP_OPENTUNE_PATH: '/Users/user/Apps/OpenTune' },
    });
    expect(text).toContain('/Users/user/Apps/OpenTune');
    expect(text).not.toContain('~');
  });

  it('treats an unsubstituted settings placeholder as not set', () => {
    const text = formatClientConfig('cursor', {
      ...LINUX_UNSET,
      env: { OPENTUNE_MCP_OPENTUNE_PATH: '${user_config.opentune_path}' },
    });
    expect(text).toContain('<absolute path of the OpenTune executable>');
    expect(text).not.toContain('user_config');
  });

  it('points Linux users away from Claude Desktop', () => {
    const text = formatClientConfig('claude-desktop', LINUX_UNSET);
    expect(text).toContain('use claude-code or cursor');
    expect(text).not.toContain('.mcpb');
  });

  it('starts npx through cmd on Windows', () => {
    expect(formatClientConfig('cursor', WIN)).toContain('"command": "cmd"');
    expect(formatClientConfig('claude-code', WIN)).toContain('-- cmd /c npx -y @synchain/opentune-mcp');
    expect(formatClientConfig('workbuddy', WIN)).toContain('"command": "cmd"');
  });

  it('starts npx directly in the clients that find npx.cmd by themselves', () => {
    for (const client of ['codex', 'agy', 'dsh'] as const) {
      expect(formatClientConfig(client, WIN)).toContain('@synchain/opentune-mcp');
      expect(formatClientConfig(client, WIN)).not.toMatch(/\bcmd\b/);
    }
  });

  it('gives plain npx to the clients that run in a terminal, and the absolute one to WorkBuddy, on macOS', () => {
    for (const client of ['codex', 'agy', 'dsh'] as const) {
      expect(formatClientConfig(client, MAC_NVM)).not.toContain('.nvm');
    }
    expect(formatClientConfig('workbuddy', MAC_NVM)).toContain('"command": "~/.nvm/versions/node/v22.12.0/bin/npx"');
  });

  it('names the plugin first, then the server alone, for the clients that can install the plugin', () => {
    for (const client of ['codex', 'agy', 'dsh'] as const) {
      const text = formatClientConfig(client, WIN);
      expect(text.indexOf('recommended: the plugin')).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('recommended: the plugin')).toBeLessThan(text.indexOf('Advanced: only the server'));
    }
  });

  it('gives WorkBuddy the server and the skills as steps, and the plugin page only as the shorter way', () => {
    // The plugin page depends on the account: the one WorkBuddy was tried with had none, so it cannot be the main way.
    const text = formatClientConfig('workbuddy', WIN);
    const at = ['Add MCP', '"mcpServers"', 'opentune-plugin.zip', '~/.workbuddy-ai/skills', 'has a plugin page'].map(
      (part) => text.indexOf(part),
    );
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('names the marketplace and the plugin folder that the repository has', () => {
    const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
    const market = JSON.parse(read('.agents/plugins/marketplace.json')) as {
      name: string;
      plugins: { name: string; source: { path: string; ref: string } }[];
    };
    const plugin = market.plugins[0];
    if (plugin === undefined) throw new Error('no plugin in the Codex marketplace');
    const dir = plugin.source.path.replace(/^\.\//, '');
    expect(formatClientConfig('codex', WIN)).toContain(`codex plugin add ${plugin.name}@${market.name}\n`);
    expect(formatClientConfig('agy', WIN)).toContain(`/tree/${plugin.source.ref}/${dir}\n`);
    expect(formatClientConfig('dsh', WIN)).toContain(`#${plugin.source.ref}&path:/${dir}"`);
    expect(existsSync(new URL(`../../${dir}/package.json`, import.meta.url))).toBe(true);
  });

  it('allows ten minutes for a call wherever the snippet can say so', () => {
    expect(formatClientConfig('codex', WIN)).toContain('tool_timeout_sec = 600\n');
    expect(formatClientConfig('dsh', WIN)).toContain('toolCallTimeoutMs: 600000\n');
  });

  it('prints TOML and YAML strings with backslashes escaped', () => {
    const escaped = JSON.stringify(WIN.env.OPENTUNE_MCP_OPENTUNE_PATH);
    expect(formatClientConfig('codex', { ...WIN, fullPaths: true })).toContain(
      `OPENTUNE_MCP_OPENTUNE_PATH = ${escaped}`,
    );
    expect(formatClientConfig('dsh', { ...WIN, fullPaths: true })).toContain(`OPENTUNE_MCP_OPENTUNE_PATH: ${escaped}`);
  });

  it('shows real paths in the Antigravity command, which is run as printed', () => {
    expect(formatClientConfig('agy', WIN)).toContain(
      `OPENTUNE_MCP_OPENTUNE_PATH=${String(WIN.env.OPENTUNE_MCP_OPENTUNE_PATH)}`,
    );
    expect(formatClientConfig('agy', WIN)).not.toContain('~');
  });

  it('quotes a path for a POSIX shell so that nothing in it is expanded', () => {
    const at = (value: string): ClientConfigDeps => ({
      ...LINUX_UNSET,
      platform: 'darwin',
      env: { OPENTUNE_MCP_OPENTUNE_PATH: value },
    });
    for (const client of ['agy', 'claude-code'] as const) {
      expect(formatClientConfig(client, at("/Apps/$HOME `x`/it's/OpenTune"))).toContain(
        String.raw`OPENTUNE_MCP_OPENTUNE_PATH='/Apps/$HOME ` + '`x`' + String.raw`/it'\''s/OpenTune'`,
      );
      expect(formatClientConfig(client, at('/My Apps/OpenTune'))).toContain('_PATH="/My Apps/OpenTune"');
    }
  });

  it('puts a placeholder where the OpenTune path is not set, and says so', () => {
    for (const client of CLIENTS.filter((c) => c !== 'claude-desktop')) {
      const text = formatClientConfig(client, LINUX_UNSET);
      expect(text).toContain('<absolute path of the OpenTune executable>');
      expect(text).toContain('is not set in this shell');
    }
  });

  it('recommends the MCPB package first for Claude Desktop, with the checksum file', () => {
    const text = formatClientConfig('claude-desktop', WIN);
    expect(text.indexOf('recommended: install the MCPB package')).toBeLessThan(text.indexOf('Advanced'));
    expect(text).toContain('/releases/download/v1.2.3/opentune-mcp-1.2.3.mcpb');
    expect(text).toContain('opentune-mcp-1.2.3.mcpb.sha256');
    expect(text).toContain('%APPDATA%\\Claude\\claude_desktop_config.json');
  });

  it('always says it wrote nothing, and carries no secret', () => {
    for (const client of CLIENTS) {
      const text = formatClientConfig(client, { ...WIN, env: { ...WIN.env, OPENTUNE_MCP_TOKEN: 'secret-value' } });
      expect(text).toContain('Nothing was written');
      expect(text).not.toContain('secret-value');
    }
  });

  it('prints JSON that parses, with backslashes escaped', () => {
    const text = formatClientConfig('cursor', { ...WIN, fullPaths: true });
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    const parsed = JSON.parse(text.slice(start, end + 1)) as {
      mcpServers: { opentune: { env: Record<string, string> } };
    };
    expect(parsed.mcpServers.opentune.env.OPENTUNE_MCP_OPENTUNE_PATH).toBe(WIN.env.OPENTUNE_MCP_OPENTUNE_PATH);
  });

  it('quotes a Claude Code argument that contains a space', () => {
    const text = formatClientConfig('claude-code', {
      ...LINUX_UNSET,
      env: { OPENTUNE_MCP_OPENTUNE_PATH: '/opt/Open Tune/OpenTune' },
    });
    expect(text).toContain('opentune --scope user -e OPENTUNE_MCP_OPENTUNE_PATH="/opt/Open Tune/OpenTune" --');
  });
});
