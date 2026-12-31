// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// `opentune-mcp doctor --client <name>`: prints the configuration that registers this server with
// an MCP client. It only prints; it never reads or writes a client's configuration file. Paths are
// shown with the home directory replaced by ~ unless the caller asks for full paths; the commands for
// Claude Code and Antigravity are the exception because they are run as printed.

import path from 'node:path';

import { OPENTUNE_PATH_ENV, configuredOpentunePath } from '../launch/config.js';
import { redactHome } from './doctor.js';

export const CLIENTS = ['claude-code', 'claude-desktop', 'cursor', 'codex', 'agy', 'dsh', 'workbuddy'] as const;
export type ClientName = (typeof CLIENTS)[number];

export const isClientName = (value: string): value is ClientName => (CLIENTS as readonly string[]).includes(value);

export interface ClientConfigDeps {
  readonly env: NodeJS.ProcessEnv;
  readonly platform: NodeJS.Platform;
  readonly home: string;
  /** process.execPath: the node that runs this program. */
  readonly execPath: string;
  readonly version: string;
  /** Show real paths instead of replacing the home directory with ~. */
  readonly fullPaths: boolean;
}

const PACKAGE = '@synchain/opentune-mcp';
const SERVER_KEY = 'opentune';
const RELEASES = 'https://github.com/synchain-oss/opentune-mcp-server/releases';
const PATH_PLACEHOLDER = '<absolute path of the OpenTune executable>';
const REPOSITORY = 'synchain-oss/opentune-mcp-server';
/** The plugin in the repository, on the branch that holds the latest release. */
const PLUGIN_BRANCH = 'prod';
const PLUGIN_DIR = 'plugins/opentune';
/** Longest wait for one tool call: an import, a render or an export can take minutes. */
const TOOL_TIMEOUT_SEC = 600;

/** Clients that run in a terminal, with the PATH of its shell. */
const TERMINAL_CLIENTS: readonly ClientName[] = ['claude-code', 'codex', 'agy', 'dsh'];
/** Clients that find npx.cmd on Windows by themselves; the others can only start it through cmd. */
const NPX_CLIENTS: readonly ClientName[] = ['codex', 'agy', 'dsh'];
/** Clients whose configuration file is not JSON. */
const JSON_FREE: readonly ClientName[] = ['codex', 'dsh'];
/** Clients whose snippet is a shell command with the OpenTune path in it. */
const COMMAND_CLIENTS: readonly ClientName[] = ['claude-code', 'agy'];

/** A GUI app on macOS only has the system directories on its PATH; node from anywhere else needs an absolute npx. */
const SYSTEM_NODE_DIR = /^\/usr(?:\/local)?\/bin\//;

interface ServerEntry {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

function serverEntry(
  client: ClientName,
  deps: ClientConfigDeps,
  opentunePath: string,
  show: (p: string) => string,
): ServerEntry {
  const env: Record<string, string> = { [OPENTUNE_PATH_ENV]: opentunePath };
  if (deps.platform === 'win32' && !NPX_CLIENTS.includes(client)) {
    // npx is a .cmd file there, which these clients can only start through cmd.
    return { command: 'cmd', args: ['/c', 'npx', '-y', PACKAGE], env };
  }
  if (deps.platform === 'darwin' && !TERMINAL_CLIENTS.includes(client) && !SYSTEM_NODE_DIR.test(deps.execPath)) {
    // A GUI app does not read the shell profile, so node from Homebrew or a version manager is not on its PATH.
    const nodeDir = path.posix.dirname(deps.execPath);
    return {
      command: show(path.posix.join(nodeDir, 'npx')),
      args: ['-y', PACKAGE],
      env: { PATH: `${show(nodeDir)}:/usr/local/bin:/usr/bin:/bin`, ...env },
    };
  }
  return { command: 'npx', args: ['-y', PACKAGE], env };
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

function desktopConfigPath(platform: NodeJS.Platform): string | null {
  if (platform === 'win32') return '%APPDATA%\\Claude\\claude_desktop_config.json';
  if (platform === 'darwin') return '~/Library/Application Support/Claude/claude_desktop_config.json';
  return null;
}

/**
 * Quotes one argument for a shell line. In a POSIX shell, single quotes keep what double quotes would expand. On
 * Windows no quoting is read alike by cmd and PowerShell, so a path with `$`, a backtick or `%` has to be checked there.
 */
function quote(text: string, platform: NodeJS.Platform): string {
  if (platform !== 'win32' && /[$`\\"!]/.test(text)) return `'${text.replaceAll("'", `'\\''`)}'`;
  return /^[\w@%+=:,./\\-]+$/.test(text) ? text : `"${text.replaceAll('"', '\\"')}"`;
}

/** What the clients that install the plugin from the repository have in common. */
const pluginLines = (client: string, ...commands: string[]): string[] => [
  `${client}, recommended: the plugin, which brings the MCP server and the skills. Run this once in a terminal.`,
  '',
  ...commands.map((command) => `  ${command}`),
  '',
  `The plugin takes the path of the OpenTune executable from the environment variable ${OPENTUNE_PATH_ENV}`,
  `(set it for your user, then restart ${client}). Without it, start OpenTune yourself first.`,
];

function codexLines(entry: ServerEntry): string[] {
  return [
    ...pluginLines(
      'Codex',
      `codex plugin marketplace add ${REPOSITORY}`,
      `codex plugin add ${SERVER_KEY}@synchain-opentune`,
      'codex features disable omit_skill_descriptions',
    ),
    '',
    'Do not skip the third command. By default Codex shows the model only the names of skills, and then a small model',
    'often works without them. The command changes a setting of Codex: it shows the descriptions of all your skills. If',
    'you leave it out, name the skill in every request ("use the opentune-beat-grid skill").',
    '',
    'Start OpenTune yourself before you use it. When Codex exits, it closes an OpenTune that the agent started, and',
    'unsaved work in it is lost.',
    '',
    'Advanced: only the server, without the skills. Add this to ~/.codex/config.toml instead of installing the plugin.',
    '',
    // A JSON string is also a valid TOML basic string.
    `  [mcp_servers.${SERVER_KEY}]`,
    `  command = ${JSON.stringify(entry.command)}`,
    `  args = [${entry.args.map((arg) => JSON.stringify(arg)).join(', ')}]`,
    '  startup_timeout_sec = 120',
    `  tool_timeout_sec = ${String(TOOL_TIMEOUT_SEC)}`,
    '',
    `  [mcp_servers.${SERVER_KEY}.env]`,
    ...Object.entries(entry.env).map(([k, v]) => `  ${k} = ${JSON.stringify(v)}`),
  ];
}

function agyLines(entry: ServerEntry, platform: NodeJS.Platform): string[] {
  const envFlags = Object.entries(entry.env).map(([k, v]) => `-e ${k}=${quote(v, platform)}`);
  return [
    ...pluginLines(
      'Antigravity',
      `agy plugin install https://github.com/${REPOSITORY}/tree/${PLUGIN_BRANCH}/${PLUGIN_DIR}`,
    ),
    '',
    'Advanced: only the server, without the skills. Run this instead of installing the plugin.',
    '',
    `  agy mcp add ${envFlags.join(' ')} ${SERVER_KEY} -- ${[entry.command, ...entry.args].join(' ')}`,
  ];
}

function dshLines(entry: ServerEntry): string[] {
  return [
    ...pluginLines('DSH', `dsh plugin --profile web add "github:${REPOSITORY}#${PLUGIN_BRANCH}&path:/${PLUGIN_DIR}"`),
    '',
    'The command needs pnpm on the PATH (npm install -g pnpm). Replace web if you use another profile.',
    '',
    'Advanced: only the server, without the skills. Add this to ~/.dsh/cordis.patch.yml instead of installing the',
    'plugin (replace a line that holds only []).',
    '',
    // A JSON string is also a valid YAML scalar in double quotes.
    '  - insert:',
    `      - id: ${SERVER_KEY}-mcp`,
    '        name: "@deepseek-ai/dsh-mcp-client"',
    '        config:',
    `          serverName: ${SERVER_KEY}`,
    '          transport: stdio',
    `          command: ${entry.command}`,
    `          args: [${entry.args.map((arg) => JSON.stringify(arg)).join(', ')}]`,
    '          env:',
    ...Object.entries(entry.env).map(([k, v]) => `            ${k}: ${JSON.stringify(v)}`),
    `          toolCallTimeoutMs: ${String(TOOL_TIMEOUT_SEC * 1000)}`,
  ];
}

export function formatClientConfig(client: ClientName, deps: ClientConfigDeps): string {
  const redactions: string[] = [];
  const show = (p: string) => {
    if (deps.fullPaths) return p;
    const shown = redactHome(p, deps.home, deps.platform);
    if (shown !== p) redactions.push(p);
    return shown;
  };
  // These snippets are a shell command run as printed, and no shell expands ~ everywhere (cmd and
  // PowerShell never do), so they always show real paths. They are printed only in the user's own terminal.
  const shownPath = COMMAND_CLIENTS.includes(client) ? (p: string) => p : show;
  const configured = configuredOpentunePath(deps.env);
  const opentunePath = configured === undefined ? PATH_PLACEHOLDER : shownPath(configured);
  const entry = serverEntry(client, deps, opentunePath, shownPath);
  const mcpServers = json({
    mcpServers: { [SERVER_KEY]: { command: entry.command, args: entry.args, env: entry.env } },
  });
  const lines: string[] = [];

  if (client === 'claude-code') {
    // The name comes first: --env/-e take any number of values, so a name after them would be read as one.
    // On Windows, claude.cmd is named explicitly: in PowerShell, claude resolves to the npm-generated
    // claude.ps1, and PowerShell drops the lone -- before the program sees it.
    const envFlags = Object.entries(entry.env).map(([k, v]) => `-e ${k}=${quote(v, deps.platform)}`);
    const program = deps.platform === 'win32' ? 'claude.cmd' : 'claude';
    lines.push(
      'Claude Code: run this once in a terminal.',
      '',
      `  ${program} mcp add ${SERVER_KEY} --scope user ${envFlags.join(' ')} -- ${[entry.command, ...entry.args].join(' ')}`,
      '',
      '--scope user makes the server available in every project; leave it out to register it for the current project only.',
    );
    if (deps.platform === 'win32') {
      lines.push(
        '',
        'The command says claude.cmd on purpose: in PowerShell, claude runs claude.ps1, which swallows the -- and',
        'fails with "missing required argument". It works the same in cmd.',
      );
    }
  } else if (client === 'cursor') {
    lines.push(
      'Cursor: put this in ~/.cursor/mcp.json (all projects) or .cursor/mcp.json (one project).',
      '',
      mcpServers,
    );
  } else if (client === 'codex') {
    lines.push(...codexLines(entry));
  } else if (client === 'agy') {
    lines.push(...agyLines(entry, deps.platform));
  } else if (client === 'dsh') {
    lines.push(...dshLines(entry));
  } else if (client === 'workbuddy') {
    lines.push(
      'WorkBuddy: first the server, then the skills. The folder below is that of WorkBuddy AI, the international edition; the',
      'edition for China uses ~/.workbuddy instead of ~/.workbuddy-ai.',
      '',
      '1. Open the connectors page, go to the custom connectors and choose Add MCP. It edits ~/.workbuddy-ai/mcp.json. Put',
      'this in, or only the opentune entry when mcpServers has others already, save, and press Trust at opentune:',
      '',
      mcpServers,
      '',
      'If opentune does not show, quit WorkBuddy completely and start it again.',
      '',
      '2. Download opentune-plugin.zip from the latest release and unpack it. Copy the four folders in its skills folder into',
      '~/.workbuddy-ai/skills, or upload them one by one on the skills page:',
      '',
      `  https://github.com/${REPOSITORY}/releases/latest`,
      '',
      'If your WorkBuddy has a plugin page (it depends on the account), one step does both: choose + there, enter the',
      `marketplace address ${REPOSITORY}, and install ${SERVER_KEY}. Then start OpenTune yourself before`,
      'you ask for something.',
    );
  } else if (desktopConfigPath(deps.platform) === null) {
    return 'Claude Desktop is not available on this platform; use claude-code or cursor instead.\n\nNothing was written; this command only prints.\n';
  } else {
    const file = desktopConfigPath(deps.platform);
    const base = `${RELEASES}/download/v${deps.version}/opentune-mcp-${deps.version}`;
    lines.push(
      'Claude Desktop, recommended: install the MCPB package. It needs no Node.js setup of its own and asks for the',
      'OpenTune executable in a settings form.',
      '',
      `  1. Download ${base}.mcpb`,
      `     and ${base}.mcpb.sha256 (the expected sha256 of the package).`,
      '  2. Compare the checksum: sha256sum -c opentune-mcp-' +
        deps.version +
        '.mcpb.sha256   (Windows: certutil -hashfile <file> SHA256).',
      '  3. Open the .mcpb file, or drag it into Settings > Extensions, and choose Install.',
      '  4. In the extension settings, set "OpenTune executable" to a build of OpenTune with the control interface.',
      '',
      'Advanced: register the npm package by hand instead.',
      `  Add this to ${String(file)} (create the file if it does not exist), then restart Claude Desktop.`,
      '',
      mcpServers,
    );
  }
  if (entry.env[OPENTUNE_PATH_ENV] === PATH_PLACEHOLDER) {
    lines.push(
      '',
      `Replace ${PATH_PLACEHOLDER} with the real path (${OPENTUNE_PATH_ENV} is not set in this shell), or`,
      'leave the setting out to use only an OpenTune you have already started.',
    );
  }
  if (redactions.length > 0) {
    lines.push(
      '',
      `Paths are shown with ~ for your home directory, but neither a ${JSON_FREE.includes(client) ? '' : 'JSON '}configuration file nor every shell expands`,
      '~, so write the full path there, or run this command again with --full-paths.',
    );
  }
  lines.push('', 'Nothing was written; this command only prints.');
  return `${lines.join('\n')}\n`;
}
