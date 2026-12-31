<!--
SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
SPDX-License-Identifier: MIT
-->

# Installing OpenTune MCP Server (by Synchain)

This page is about the MCP client configuration and about the plugin in Codex, Antigravity, DSH and WorkBuddy. The Claude
Code plugin and the skills for Claude Desktop are described under Install in the [README](../README.md#install). A Chinese version
follows separately.

`opentune-mcp doctor --client <claude-code|claude-desktop|cursor|codex|agy|dsh|workbuddy>` prints the configuration for a
client with your own paths filled in. It only prints; it never writes a client's configuration file.

## Claude Desktop: MCPB package (recommended)

An MCPB package (`.mcpb`) is a one-file extension that Claude Desktop installs with a click. It contains the
server bundle and asks for the one setting the server needs, so you do not edit any JSON.

Requirements: Claude Desktop with extension support (it runs Node.js extensions with its own runtime, which must
be Node.js 22 or later; the manifest states this), and a build of OpenTune Standalone that includes the control interface (the file
`opentune-control.json` sits next to its executable).

1. Download `opentune-mcp-<version>.mcpb` and `opentune-mcp-<version>.mcpb.sha256` from the
   [GitHub Releases](https://github.com/synchain-oss/opentune-mcp-server/releases) page of this repository.
2. Check the download against the checksum file:
   - macOS / Linux: `sha256sum -c opentune-mcp-<version>.mcpb.sha256` (macOS: `shasum -a 256 -c`).
   - Windows: `certutil -hashfile opentune-mcp-<version>.mcpb SHA256`, and compare the output with the file.
3. Open the `.mcpb` file (or drag it into Settings > Extensions) and choose Install.
4. In the extension's settings, set **OpenTune executable** to the OpenTune executable with the control
   interface. This becomes `OPENTUNE_MCP_OPENTUNE_PATH` for the server. Leave it empty to use only an OpenTune
   that you started yourself.

The package is not signed. It is built reproducibly: building the same release twice gives the same bytes, so
the published sha256 can be checked by anyone who builds the tag themselves (`npm ci`, `npm run build`,
`npm run mcpb:pack`).

### Maintainers

- `mcpb/manifest.json` is the manifest (version 0.3). Its tool list mirrors `test/golden/tools-list.json`; after
  a tool change run `node scripts/mcpb.mjs sync-tools` and format the file.
- `npm run mcpb:pack` writes `.cache/mcpb/opentune-mcp-<version>.mcpb` and a `.sha256` file next to it.
- `npm run mcpb:validate` runs `mcpb validate` with the version pinned in `scripts/mcpb-tool/`.

## Claude Desktop: JSON configuration (advanced)

Run `opentune-mcp doctor --client claude-desktop` and follow the second half of its output.

## Claude Code

Run `opentune-mcp doctor --client claude-code` and run the printed `claude mcp add` command. The name (`opentune`) comes
first and `-e` sets the environment variable, because `-e`/`--env` takes any number of values and would otherwise swallow
the name. `--scope user` makes the server available in every project; leave it out for the current project only. On
Windows the command starts with `claude.cmd`; see [Troubleshooting](TROUBLESHOOTING.md#claude-code-mcp-add-fails-in-powershell).

## Cursor

Run `opentune-mcp doctor --client cursor` and put the printed JSON into `~/.cursor/mcp.json`.

## The plugin in Codex, Antigravity, DSH and WorkBuddy

One folder, `plugins/opentune`, is the plugin for every client: the four skills are shared, and each client has a small
manifest of its own that starts the MCP server. What is the same everywhere:

- **Requirements.** Node.js 22 or later on the `PATH` of the client. In Codex, Antigravity and DSH the server comes from npm
  (`npx -y @synchain/opentune-mcp`), so the first start downloads it. The WorkBuddy package contains the server.
- **The OpenTune executable.** Codex, Antigravity and DSH have no settings form for it. Set the environment variable
  `OPENTUNE_MCP_OPENTUNE_PATH` for your user (Windows: `setx OPENTUNE_MCP_OPENTUNE_PATH "C:\Users\user\Apps\OpenTune\OpenTune.exe"`)
  and restart the client and its terminal, or start OpenTune yourself. Without the variable the agent can use an OpenTune
  that runs, but cannot start one.
- **The skills** are named `opentune-tuning-workflow`, `opentune-check-results`, `opentune-beat-grid` and
  `opentune-lyrics-timeline`. The last two run programs on your computer: the agent asks before it downloads them, and the
  client asks before it runs a command or lets one use the network. Their files are kept in `~/.opentune-mcp/beat-grid` and
  `~/.opentune-mcp/lyrics-timeline`, shared by all clients, so one download serves them all. Skills that were set up in
  the Claude Code plugin are found there.

### Codex

```text
codex plugin marketplace add synchain-oss/opentune-mcp-server
codex plugin add opentune@synchain-opentune
codex features disable omit_skill_descriptions
```

- **Do not skip the third command.** By default Codex tells the model only the names of skills, and a small model then tends
  to answer without them. The command writes `omit_skill_descriptions = false` under `[features]` in
  `~/.codex/config.toml`, which shows the model the descriptions of all your skills, not only of these four (a little more
  text in each session). `codex features enable omit_skill_descriptions` takes it back. If you leave it out, name the skill
  in every request, for example "use the opentune-beat-grid skill".

- **Start OpenTune yourself.** Codex ends the programs that an MCP server started when it exits, an OpenTune that the agent
  launched included. Unsaved work in it is lost.
- **Downloads.** The default sandbox gives commands no network and lets them write only in the workspace, so Codex asks for
  your approval when a skill installs its analyzer or its models.
- Without the skills: `opentune-mcp doctor --client codex` prints the block for `~/.codex/config.toml`. Keep
  `tool_timeout_sec`; an import, a render or an export can take minutes.

### Antigravity (agy)

```text
agy plugin install https://github.com/synchain-oss/opentune-mcp-server/tree/prod/plugins/opentune
```

`agy plugin validate` reports one warning, that `.mcp.json` is not loaded. That file is for Claude Code; Antigravity reads
`mcp_config.json` next to it. Without the skills: `opentune-mcp doctor --client agy` prints an `agy mcp add` command.

### DSH

```text
dsh plugin --profile web add "github:synchain-oss/opentune-mcp-server#prod&path:/plugins/opentune"
```

DSH hands this to pnpm, which must be on the `PATH` (`npm install -g pnpm`). Keep the quotation marks: `&` ends a command in
most shells. A plugin belongs to one profile, so repeat the command with another `--profile` name if you use more than one.
Without the skills: `opentune-mcp doctor --client dsh` prints the entry for `~/.dsh/cordis.patch.yml`.

### WorkBuddy

On the plugin page choose +, enter the marketplace address `synchain-oss/opentune-mcp-server`, and install `opentune`.
WorkBuddy downloads the plugin package of a published release and checks its SHA-256. Without the skills: put the JSON that
`opentune-mcp doctor --client workbuddy` prints into `~/.workbuddy-ai/mcp.json` (WorkBuddy AI, the international edition) or
`~/.workbuddy/mcp.json` (the edition for China), and trust the server when WorkBuddy asks.

Two limits. This entry follows the documentation and the code of WorkBuddy 5.13.2; it has not been tried in a running
WorkBuddy yet. And until it names a release after 0.2.0, it installs the plugin of 0.2.0, whose skills still have their old
names (without `opentune-`) and were written for Claude Code: expect the tools to work, and `beat-grid` and `lyrics-timeline`
to stop with a message about their data folder.

## macOS (Apple silicon)

The macOS test build of OpenTune (from the release `synchain-test/v1.8.0-ctl.3` on, Apple silicon only, macOS 13.3 or
later) works with the same clients; the MCPB manifest lists `darwin` next to `win32`. What differs from
Windows:

- **Official OpenTune first.** Install the official OpenTune 1.8.0 or later in `/Applications`. The test build
  contains no models; it uses the ones inside `/Applications/OpenTune.app`. `opentune-mcp doctor` reports the
  version it reads from the app's `Info.plist` (`OT_NO_OFFICIAL_INSTALL`, `OT_VERSION_UNSUPPORTED`) and whether
  `fcpe.onnx` is where the official app looks for it (`OT_MODELS_MISSING`).
- **Unpack the zip into a folder of your own** and keep its files together: `OpenTune-ctl.app`,
  `OpenTune-AI.command`, `opentune-control.json` and `SHA256SUMS`. The manifest is beside the script, not inside the
  app (a file inside the app would break its signature).
- **The configured program is `OpenTune-AI.command`.** Set **OpenTune executable** (MCPB), the `opentune_path` option of
  the plugin or `OPENTUNE_MCP_OPENTUNE_PATH` to the absolute path of that script, not to the executable inside the
  app. The server starts the script directly, in its folder, without a terminal; the script replaces itself with
  OpenTune and passes `--control-api`. Double-clicking `OpenTune-ctl.app` starts OpenTune without the control API,
  which the server then reports as `RUNNING_WITHOUT_API`.
- **Allow the first start by hand.** The build is signed ad hoc and not notarized, so Gatekeeper blocks it once; see
  [macOS: first start blocked by Gatekeeper](TROUBLESHOOTING.md#macos-first-start-blocked-by-gatekeeper). The server
  never changes file attributes and never runs `xattr`.
- **Checksum.** `shasum -a 256 -c opentune-mcp-<version>.mcpb.sha256` (the `sha256sum` that `doctor --client
claude-desktop` prints is not part of stock macOS).
- **GUI clients and `PATH`.** Cursor, Claude Desktop and WorkBuddy do not read your shell profile. When your Node.js is not in
  `/usr/bin` or `/usr/local/bin` (Homebrew on Apple silicon uses `/opt/homebrew/bin`; version managers use their own
  folder), `doctor --client` prints the full path of `npx` and a `PATH` entry. Claude Desktop's configuration file is
  `~/Library/Application Support/Claude/claude_desktop_config.json`.
- **Windows-only checks.** `OT_D3D12_NOT_COPIED` reports "Not applicable": the Direct3D 12 runtime is a Windows
  component. The skills run on macOS too (`opentune-beat-grid` with the macOS universal2 analyzer, `opentune-lyrics-timeline` on Apple
  silicon with Python 3.10 or later).

## WSL

The server must run with Windows Node.js, because OpenTune listens on `127.0.0.1` of Windows, which WSL cannot reach.
Configure the MCP client to start the server with Windows Node.js; the configuration that `opentune-mcp doctor --client
<name>` prints for Windows does that. A server that starts inside WSL reports `WSL_UNSUPPORTED_RUNTIME` (see
[Status WSL_UNSUPPORTED_RUNTIME](TROUBLESHOOTING.md#status-wsl_unsupported_runtime)). An agent in WSL can still hand over
files by path: a path argument such as `/mnt/c/Music/take1.wav` is converted to `C:\Music\take1.wav`, and results report
Windows paths.
