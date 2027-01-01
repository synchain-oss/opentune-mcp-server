**English** | [简体中文](README.zh-CN.md)

[![License](https://img.shields.io/github/license/synchain-oss/opentune-mcp-server?style=flat-square)](LICENSE)
[![Status](https://img.shields.io/badge/status-pre--release-orange?style=flat-square)](#status)

<!-- Badge row follows the org template (synchain-oss/.github, branding/badges.md): same order, flat-square.
     Do not advertise anything that is not published. -->

# OpenTune MCP Server (by Synchain)

> Tell your AI agent in plain words what to fix in a vocal, and it makes the edit in OpenTune and reports what it changed.

<p align="center"><img src="docs/images/readme/overview-en.webp" alt="A request in plain words to fix only the notes that are more than 30 cents off, the three tool calls it leads to, a redrawn OpenTune window with 5 of 10 notes corrected, and a result receipt with the cents before and after." width="820"></p>
<p align="center"><sub>Illustration: one plain-language request, the tool calls it leads to, and a receipt with each changed note in cents. The receipt combines the result of the edit with a pitch analysis before and after it. The window is redrawn and the values are examples.</sub></p>

Tuning a vocal by hand means finding and correcting notes one by one. With OpenTune MCP Server you say what you want, for example "Pull the out-of-tune notes of the second phrase into tune" or "Raise the whole vocal by 2 semitones, then export it". Your AI agent, for example in Claude Code, Claude Desktop or Cursor, does the steps in [OpenTune](https://github.com/YuFeng926/OpenTune), the open-source AI vocal pitch-correction app, and tells you what each step changed.

[Website](https://www.synchain.ca/) · [Releases](https://github.com/synchain-oss/opentune-mcp-server/releases) · [Install](#install) · [What you can ask for](docs/features.md)

**State:** early release. The current version is 0.3.0, from [Releases](https://github.com/synchain-oss/opentune-mcp-server/releases) or [npm](https://www.npmjs.com/package/@synchain/opentune-mcp).

**What you need:** two OpenTune programs on your computer. One is an installed official OpenTune, which supplies the models. The other is an [unofficial test build](https://github.com/synchain-oss/OpenTune/releases) of OpenTune, which the server controls (Windows x64, or macOS on Apple silicon). The official OpenTune alone does not work. The full list is under [Prerequisites](#prerequisites).

OpenTune MCP Server is an open-source project led by [Synchain](https://www.synchain.ca/), released under the [MIT License](LICENSE). It is a separate program that talks to OpenTune; it is not part of OpenTune itself. OpenTune is a project of DAYA STUDIO.

## Why OpenTune MCP Server

- **Ask in plain words.** "Move the second vocal 0.5 seconds later and fade it in." The agent finds the clip and makes the edit.
- **Fix only what is off.** "Pull back only the notes that are more than 30 cents off and leave the rest alone."
- **See what changed.** Every result lists what changed, with the values before and after where there are any. For pitch, the agent can also check how many cents each note is off before and after a correction. The number after a correction comes from the corrected pitch curve, not from the rendered audio.
- **Preview first.** Note edits, auto-tune and most arrangement edits can run as a preview that predicts the change without applying it. Other changes have no preview, for example timing edits, the key or pitch shift of a clip, track settings and copying a clip.
- **You decide the risky steps.** The server instructs the agent to ask for your agreement before a step that destroys something or cannot be undone, and you can also set your AI client to ask before it runs those tools. Every result says whether the change can be undone and, where there is a way, how to go back.
- **The server stays on your computer.** It talks to OpenTune on the same machine and opens no network port of its own. Your AI client may still send the conversation and the tool results to its provider.

The server does not judge how a vocal sounds, and the agent cannot hear. You judge the result by listening.

## How you use it

1. **Ask.** Say what you want in your AI client, in plain words.
2. **Check the preview.** The agent reads the project and measures the pitch. It can show what a change would do before it applies it. The server tells it to ask you before a step that cannot be undone, unless you asked for exactly that step.
3. **Read the result.** The change is made in OpenTune. The result lists what changed, in numbers, and whether it can be undone.

<p align="center"><img src="docs/images/readme/request-to-receipt-en.gif" alt="Animated illustration: a request is typed, the pitch is analysed, a preview is shown, the user says yes, five notes move and a result receipt appears." width="820"></p>
<p align="center"><sub>Illustration, not a recording: analyse, preview, ask, apply, then report what changed. The report combines the result of the edit with a pitch analysis before and after it.</sub></p>

## Status

This README is about version **0.3.0**, an early release. The builds that earlier versions were checked with are in the [compatibility table](docs/COMPATIBILITY.md#which-opentune-build-goes-with-which-server).

<!-- BEGIN GENERATED compatibility:box (from compatibility.json; run npm run compat:update) -->

> **Which OpenTune build to use.** OpenTune MCP Server 0.3.0 goes with these OpenTune builds; each line says whether it was checked:
>
> - Test build [`synchain-test/v1.8.0-ctl.3`](https://github.com/synchain-oss/OpenTune/releases/tag/synchain-test/v1.8.0-ctl.3) (Windows x64, macOS Apple silicon): checked on Windows x64 only.
> - Test build [`synchain-test/v1.8.0-ctl.2`](https://github.com/synchain-oss/OpenTune/releases/tag/synchain-test/v1.8.0-ctl.2) (Windows x64): listed, not verified with this version of the server.
> - Upstream OpenTune, branch `standalone` at `86bf698`, built with the control API switched on (CMake option `OPENTUNE_ENABLE_CONTROL_API`): listed, not verified with this version of the server.
>
> Any other build is not covered: it may work, but nobody has checked it. An official OpenTune release without the control API does not work. `opentune_get_status` and `opentune-mcp doctor` tell you which build is running and whether it is listed. Details: [Compatibility](docs/COMPATIBILITY.md#which-opentune-build-goes-with-which-server).

<!-- END GENERATED compatibility:box -->

> **Early release (0.3.0).** The npm package [`@synchain/opentune-mcp`](https://www.npmjs.com/package/@synchain/opentune-mcp), the Claude Code plugin and the MCPB package are published; see [GitHub Releases](https://github.com/synchain-oss/opentune-mcp-server/releases). The control API was merged into upstream OpenTune on 2026-11-16 ([YuFeng926/OpenTune#52](https://github.com/YuFeng926/OpenTune/pull/52)). The source of the official releases 1.8.3 and 1.8.4 (the latest, 2026-12-15) contains it, switched off by default (CMake option `OPENTUNE_ENABLE_CONTROL_API`), so the official releases still come without a control API. The server still needs an unofficial build of OpenTune, and the existing [test builds](https://github.com/synchain-oss/OpenTune/releases) of the fork are the ones that are known to work. The fork is no longer maintained and publishes no new test builds; the existing ones stay available. Specification `1.1.0` of the protocol (`spec/otcp/v1/`, not released yet) also describes the behaviour of the upstream code as it was merged, which has not been verified against a real build yet; upstream has since moved to protocol 2, which this server does not accept (see the table below). Tool names are now fixed; a renamed tool keeps its old name, marked deprecated, for one minor version.

| Setup | Status |
| --- | --- |
| Windows x64, with the unofficial test build of OpenTune from [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune) (it has the control API; the builds that exist stay available, no new ones are published) | Supported. |
| A build of upstream OpenTune that you make yourself with the CMake option `OPENTUNE_ENABLE_CONTROL_API` switched on | It depends on the source. Source from before 2026-12-12, which includes the tag of 1.8.3, speaks protocol 1: expected to work, described by specification `1.1.0`, not yet verified against a real build. Since 2026-12-12 upstream speaks protocol 2 (1.8.4 and the current `standalone` branch); this server accepts only protocol 1: it does not start such a build ([`NO_API_BUILD`](docs/TROUBLESHOOTING.md#status-no_api_build)), and reports [`PROTOCOL_MISMATCH`](docs/TROUBLESHOOTING.md#status-protocol_mismatch) when one is already running. Both statements come from reading the code; neither kind of build was run. |
| Official OpenTune release (1.8.3 and 1.8.4 contain the source of the control API, switched off by default, so the release has none) | Does not work: `opentune_get_status` reports `NO_API_BUILD`. If the configuration points at the test build but an official OpenTune is the one running, it reports `RUNNING_WITHOUT_API`. |
| macOS on Apple silicon (macOS 13.3 or later), with the macOS test build of OpenTune from `synchain-test/v1.8.0-ctl.3` on | Pre-release support. The test build is not notarized, so the first start needs a manual approval; see [Troubleshooting](docs/TROUBLESHOOTING.md#macos-first-start-blocked-by-gatekeeper). Intel Macs are not supported. |
| Linux | Not supported: OpenTune itself has no Linux build. |
| WSL | The server must run with Windows Node.js; see [WSL](#wsl). |

The OpenTune VST3/ARA plug-in inside a DAW is not covered; only OpenTune Standalone is.

## Prerequisites

- **Node.js 22 or later** (not needed for the MCPB package, which Claude Desktop runs with its own runtime).
- **An installed official OpenTune, version 1.7.9 or newer** (on macOS: 1.8.0 or newer, in `/Applications/OpenTune.app`). The test build contains no models and no Direct3D 12 runtime; it uses the ones of the official installation. On Windows, OpenTune 1.7.9 must be installed in its default location, because it keeps its models in its install folder. OpenTune 1.8.1 can be installed anywhere; it keeps its models in `%ProgramData%\OpenTune\Models`.
- **The unofficial test build**, a zip that you unpack to a folder outside Program Files. Check that `opentune-control.json` sits next to `OpenTune.exe`. On macOS the zip holds `OpenTune-ctl.app` and, beside it, `OpenTune-AI.command`, `opentune-control.json` and `SHA256SUMS`: unpack it into a folder of your own and keep the files together. The first start is blocked by Gatekeeper until you allow it once by hand (see [Troubleshooting](docs/TROUBLESHOOTING.md#macos-first-start-blocked-by-gatekeeper)).
- **`OPENTUNE_MCP_OPENTUNE_PATH`** set to the absolute path of the test build's `OpenTune.exe` (on macOS: of `OpenTune-AI.command`, not of the executable inside the app). The install snippets below set it for you.

Run `npx -y @synchain/opentune-mcp doctor` to check all of this (it never starts OpenTune); every check it reports has a section in [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## First launch

The first time OpenTune starts with a fresh data folder it shows a one-time welcome (onboarding) dialog. A person has to answer it once, in the OpenTune window. While that dialog or any other modal dialog is open, every write operation fails with `BUSY` (reason `modal_open`). Answer the dialog, then try again.

## Install

`npx -y @synchain/opentune-mcp doctor --client <claude-code|claude-desktop|cursor|codex|agy|dsh|workbuddy>` prints the configuration for a client with your own paths filled in. (Where this README says `opentune-mcp`, write `npx -y @synchain/opentune-mcp`, unless you installed the package with npm.) It only prints; it never writes a client's configuration file. The snippets below are what it prints on Windows, with `C:\Users\user\Apps\OpenTune\OpenTune.exe` standing for the path of your test build. On macOS the same commands work without the `cmd /c` wrapper and with `/Users/user/Apps/OpenTune-ctl/OpenTune-AI.command` as the path (see the macOS snippets after the Cursor example).

**Claude Desktop (recommended): the MCPB package.** Download `opentune-mcp-<version>.mcpb` and its `.sha256` file from the [GitHub Releases](https://github.com/synchain-oss/opentune-mcp-server/releases) page, check the checksum, open the `.mcpb` file (or drag it into Settings > Extensions) and choose Install. In the extension settings, set "OpenTune executable" to the test build's `OpenTune.exe`. Details: [docs/install.md](docs/install.md). Advanced: register the npm package by hand with `opentune-mcp doctor --client claude-desktop`.

**Claude Desktop: the skills.** Claude Desktop's chat does not run the MCP server inside a Claude Code plugin, so it gets the tools from the MCPB package above. The workflow guidance comes separately: extract `opentune-skills-<version>.zip` from the same release and upload each zip in it as a skill in Claude's settings. The skills contain instructions only and act through the MCP tools, so they help where the MCPB package is installed; claude.ai in a browser has no local tools. Skills that need local tools (the `opentune-lyrics-timeline` Python runtime, the `opentune-beat-grid` analyzer it downloads) ship with the plugin only. If you uploaded the skills of 0.2.0, remove them first: they are named `tuning-workflow` and `check-results` there, so the new ones do not replace them.

**Claude Code (recommended): the plugin.** The plugin holds the MCP server and the skills that guide the editing workflow, and needs Node.js 22 or later on `PATH`. Run these two commands once in a terminal (they work the same in PowerShell). `--config` sets the "OpenTune executable" option to the test build's `OpenTune.exe`; leave it out to set it later in `/config`, or to use only an OpenTune that you start yourself.

```text
claude plugin marketplace add synchain-oss/opentune-mcp-server
claude plugin install opentune@synchain-opentune --config opentune_path=C:\Users\user\Apps\OpenTune\OpenTune.exe
```

The marketplace hands out the plugin of the latest release, which carries the same version as the npm and MCPB packages of that release. Updates are not installed by themselves: run `claude plugin update opentune@synchain-opentune`, or turn on auto-update for the `synchain-opentune` marketplace in `/plugin`. In a session the tools are named `mcp__plugin_opentune_opentune__<tool>`.

**Claude Code without the plugin:** run this once in a terminal. `--scope user` makes the server available in every project (leave it out to register it for the current project only). On Windows the command says `claude.cmd` because PowerShell would otherwise run `claude.ps1`, which swallows the `--` and fails with `missing required argument` (see [Troubleshooting](docs/TROUBLESHOOTING.md#claude-code-mcp-add-fails-in-powershell)); on macOS and Linux write `claude`.

```text
claude.cmd mcp add opentune --scope user -e OPENTUNE_MCP_OPENTUNE_PATH=C:\Users\user\Apps\OpenTune\OpenTune.exe -- cmd /c npx -y @synchain/opentune-mcp
```

**Cursor:** put this in `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "opentune": {
      "command": "cmd",
      "args": [
        "/c",
        "npx",
        "-y",
        "@synchain/opentune-mcp"
      ],
      "env": {
        "OPENTUNE_MCP_OPENTUNE_PATH": "C:\\Users\\user\\Apps\\OpenTune\\OpenTune.exe"
      }
    }
  }
}
```

**Codex, Antigravity and DSH: the plugin.** The same plugin, with the MCP server and all four skills, installs in these clients too. It needs Node.js 22 or later on `PATH`; DSH also needs pnpm. Run the lines of your client once in a terminal:

```text
codex plugin marketplace add synchain-oss/opentune-mcp-server
codex plugin add opentune@synchain-opentune
codex features disable omit_skill_descriptions
```

Do not skip the third Codex line: by default Codex shows the model only the names of skills, and a small model then often works without them. The line shows it the descriptions of all your skills. If you leave it out, name the skill in every request ("use the opentune-beat-grid skill").

```text
agy plugin install https://github.com/synchain-oss/opentune-mcp-server/tree/prod/plugins/opentune
```

```text
dsh plugin --profile web add "github:synchain-oss/opentune-mcp-server#prod&path:/plugins/opentune"
```

Set the environment variable `OPENTUNE_MCP_OPENTUNE_PATH` to the path of your test build before you start the client, or start OpenTune yourself. **In Codex, always start OpenTune yourself:** when Codex exits it closes an OpenTune that the agent started, and unsaved work is lost. To start it yourself, open `OpenTune-AI.cmd` in the folder of the test build (macOS: `OpenTune-AI.command`); `OpenTune.exe` opened directly has no control API. More about each client, and how to register the server without the skills, is in [docs/install.md](docs/install.md#codex) and in the output of `npx -y @synchain/opentune-mcp doctor --client codex` (or `agy`, `dsh`, `workbuddy`).

**WorkBuddy: the server and the skills, one after the other.** Run `npx -y @synchain/opentune-mcp doctor --client workbuddy --full-paths` in a terminal, and paste the JSON it prints into **Add MCP** (Connectors, custom connectors), press **Trust** at `opentune`, and quit WorkBuddy completely and start it again if the server does not show. Then unpack [`opentune-plugin.zip`](https://github.com/synchain-oss/opentune-mcp-server/releases/latest) and copy the four folders in its `skills` folder into `~/.workbuddy-ai/skills` (the edition for China: `~/.workbuddy/skills`). Details, and the shorter way for accounts that have a plugin page: [docs/install.md](docs/install.md#workbuddy).

**On macOS** the commands drop the `cmd /c` wrapper, and the path is that of `OpenTune-AI.command` in the folder where you unpacked the test build (`/Users/user/Apps/OpenTune-ctl/OpenTune-AI.command` here):

```text
claude plugin marketplace add synchain-oss/opentune-mcp-server
claude plugin install opentune@synchain-opentune --config opentune_path=/Users/user/Apps/OpenTune-ctl/OpenTune-AI.command
claude mcp add opentune --scope user -e OPENTUNE_MCP_OPENTUNE_PATH=/Users/user/Apps/OpenTune-ctl/OpenTune-AI.command -- npx -y @synchain/opentune-mcp
```

The first two lines are the plugin, the last one is the registration without the plugin; use one of them. Cursor and Claude Desktop are started by the macOS desktop, which does not read your shell profile, so a Node.js from Homebrew or a version manager is not on their `PATH`. When your `node` is outside `/usr/bin` and `/usr/local/bin`, `opentune-mcp doctor --client cursor` therefore prints the full path of `npx` and a `PATH` entry for the configuration; use what it prints. Claude Desktop reads `~/Library/Application Support/Claude/claude_desktop_config.json`.

Then ask the agent to check OpenTune. It calls `opentune_get_status` first and follows the `nextStep` in the result; `opentune_launch` starts the configured OpenTune with its control API.

## Example prompts

These show what the tools do. They make no promise about how the corrected vocal sounds: judge the result by listening, and ask the agent for a different setting if it is not what you want.

1. **"Pull the out-of-tune notes of the second phrase into tune."** The agent calls `opentune_get_project` (the clips and their revisions), `opentune_analyze_pitch` (per note: how many cents the sung pitch is from its target; notes beyond the threshold are flagged) and `opentune_edit_notes` or `opentune_autotune_range` on that time range. Read the result as before and after values in cents, plus whether and how the change can be undone. With `dry_run` the agent can predict a change without applying it.
2. **"Raise the whole vocal by 2 semitones, then export it."** The agent calls `opentune_set_clip` with a pitch shift of 2 semitones (one undo step) and `opentune_export_audio` with kind `clip`. The result names the WAV file that was written; an existing file is never overwritten, the next free name is used.
3. **"Move this section 30 ms earlier."** The agent calls `opentune_edit_timing` with a `shift` of -30 ms (`delta_ms`) on that range. OpenTune does not detect beats: handle positions come from you, or from the `seed` operation. The result lists the handles and says if a move was limited (`CLAMPED`).
4. **"Open `C:\Music\take1.wav` and tune it to C major."** The agent calls `opentune_open_audio`, follows the import with `opentune_get_job` until the analysis ends, then calls `opentune_autotune_range` with mode `regenerate` and the scale C major. Long audio takes time: see [How long to wait](docs/COMPATIBILITY.md#how-long-to-wait).
5. **"Use the backing-track WAV to find the key of this song, then autotune in that key."** The agent calls `opentune_estimate_key` with `mix_path` (an absolute path to a `.wav` file) and, optionally, the vocal `clip`. The result lists the best keys with confidences, says when relative keys (which share their notes) cannot be told apart, and gives a `recommendation.key` that the agent passes to `opentune_autotune_range`. Nothing is changed by the estimate itself.
6. **"Move the second vocal 0.5 seconds later and fade it in."** The agent calls `opentune_get_project` (the clips with their timeline start, and the `arrangement_revision`), previews with `opentune_edit_arrangement` and `dry_run`, then sends a `move` (a new `start_timeline_sec`: the current start plus 0.5) and a `fade` (`fade_in_sec`) in one call, which is one undo step. This moves the clip on the timeline; it does not stretch the audio inside it (that is `opentune_edit_timing`). OpenTune has no section markers, so the agent names the clip it means by its start time and asks when two clips fit.
7. **"Mute the backing track so I can hear the vocal."** The agent reads the tracks with `opentune_get_project`, mutes the backing track with `opentune_set_tracks` (op `mute`) and, if you ask, starts playback with `opentune_transport` (action `play`). Track names are data: when it is not sure which track is the backing, it asks. A mute has no undo entry in OpenTune, as in the window; the result gives the call that unmutes, so ask for the track to be unmuted when you are done. Playback comes out of the audio device of your computer; the agent cannot hear it, so you do the listening.
8. **"Save this as a new project, `C:\Music\take1-v2.otproj`."** The agent calls `opentune_save_project` with mode `save_as` and that path; the new file becomes the project file. A different existing file is never replaced by it: for that the agent needs `opentune_save_project_overwrite`, which asks for your explicit agreement first. OpenTune has no autosave, so the agent writes an autosave copy after each step (mode `autosave`: a numbered copy in the `<name>.autosave` folder next to the project file, the newest 10 kept, your project file untouched) and overwrites the project file only when you ask or agree; the file it replaces is kept in `<name>.oldversion` (the newest 10). The undo history is not stored in the project file.

## Using it with a DAW

The exchange is by file path only; there is no DAW plug-in.

1. In your DAW, export the dry vocal as a WAV file.
2. Ask the agent to open that file in OpenTune (`opentune_open_audio`), make the edits, and export a WAV file (`opentune_export_audio`; a clip, a track or the whole mix; without `path` it is written next to the source as `<name>.opentune.wav`, and a name that is taken gets the next free one, so nothing is overwritten).
3. Import the exported WAV back into the DAW, on a new track or in place of the dry vocal.
4. To go on later, ask the agent to save the OpenTune project (`opentune_save_project`, a `.otproj` file). Only OpenTune reads that file; the DAW does not.

If your agent runs in WSL, read [WSL](#wsl) for the form of the paths.

## WSL

The server must use Node.js on Windows, because OpenTune listens on `127.0.0.1` of Windows, which WSL cannot reach: inside WSL `opentune-mcp doctor` fails the check `OT_WSL_RUNTIME` and `opentune_get_status` reports `WSL_UNSUPPORTED_RUNTIME`. Configure your MCP client to start the server with Windows Node.js (the snippets above do that). An agent in WSL can still hand over files by path: in every path argument of a tool call (`path`, `items`, `mix_path`) a path in the form `/mnt/c/Music/take1.wav` is converted to `C:\Music\take1.wav`. Results report Windows paths, such as `C:\Music\take1.opentune.wav`; that is the form your Windows DAW takes, and inside WSL the same file is `/mnt/c/Music/take1.opentune.wav`.

## What it does

OpenTune analyses a recorded vocal, shows it as notes and a pitch curve, and re-renders the corrected voice with a neural vocoder. This server lets an AI agent perform, through MCP tool calls, operations that a person can perform in the OpenTune Standalone window. The complete list is in [docs/reference.md](docs/reference.md).

- **Import and export:** open audio files and export a clip, a track or the full mix as WAV.
- **Read the analysis:** notes, pitch curves, the detected key, analysis and render status, and a pitch summary per phrase that an agent can reason about. A key can also be estimated from a WAV of the backing track or the mix.
- **Auto-tune and note edits:** run OpenTune's AUTO correction on chosen time ranges, set a note's target pitch, shift it by cents, snap it to the scale, change retune speed, vibrato and drift, and set a clip's key and pitch shift.
- **Timing:** shift a section earlier or later, and move time handles. The `opentune-beat-grid` skill measures the tempo and beat grid of a backing track or the original mix and plans those shifts for a whole song, a batch of up to 64 operations at a time; its analyzer is downloaded only after the user agrees (about 85 to 90 MB with the default model).
- **Arrangement and tracks:** move, trim, fade and set the gain of clips on the timeline; split, merge, delete and copy clips; mute, solo and set the volume and colour of tracks; show hidden tracks, duplicate and delete tracks.
- **Playback and window:** play, pause, stop and seek; set the tempo, time signature and loop; select a clip and close dialogs.
- **Projects and settings:** save a project, save it under a new name, open another one; read and change OpenTune's global settings (tuning frequency, hybrid mode, editing scheme, audio device). OpenTune has no autosave, so the agent writes a copy after each step and saves the project file when you agree. When you are done, the agent can close OpenTune; unlike the window's close button it refuses to close over unsaved changes unless you agree to lose them.
- **Undo and redo:** API changes go onto OpenTune's own undo history where OpenTune supports undo. When an action cannot be undone (some cannot, in OpenTune itself), the result says so and, where possible, includes a way to revert it.

Every change returns a structured result: what changed (before and after, with units), side effects, warnings, whether it can be undone, and how to revert it when it cannot.

## Tools

The server offers 28 tools; their parameters are in [docs/reference.md](docs/reference.md). A result that cannot be undone says so in its first sentence and, where there is a way back, gives the call that restores the old state.

**Status and jobs**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_get_status` | Reports whether OpenTune can be used, with a `nextStep`, and lists the running instances. Call it first. | Read-only. |
| `opentune_launch` | Starts the configured OpenTune build with its control API, or says why it cannot. | A second instance needs `allow_second_instance`, only with your agreement. |
| `opentune_quit` | Closes OpenTune like the window's close button, and waits until it has exited. | Marked destructive. Unlike the window it refuses to close over unsaved changes (`UNSAVED_CHANGES`): the agent writes an autosave copy and asks you whether to save the project or give the changes up; `discard_unsaved: true` only with your agreement, and the changes lost then cannot be recovered. Start OpenTune again with `opentune_launch`. |
| `opentune_get_job` | Follows a long operation (import, export, analysis, project open or save). | Read-only. |
| `opentune_cancel_job` | Asks OpenTune to stop a running job. Work the job already committed stays. | A job that cannot be cancelled keeps running; the error says so. |

**Read**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_get_project` | Tracks, clips, selection, transport, and the revisions that write tools need. | Read-only. |
| `opentune_get_notes` | The notes of one clip, a page at a time, or all of them saved to a new JSON file (`output_path`). | Does not change OpenTune; with `output_path` it writes one new file and never overwrites. |
| `opentune_get_clip_details` | Duration, key, pitch shift, analysis state, time handles and AUTO modes of one clip. | Read-only. |
| `opentune_get_settings` | OpenTune's global settings: processing, audio device, recent projects, import and export limits, log lines. | Read-only. |

**Analyse**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_analyze_pitch` | How far each note is from its target, in cents, before and after the corrections. | Read-only. |
| `opentune_estimate_key` | Estimates the key of a song from a clip's vocal pitch and/or a WAV of the mix or the backing track. | Read-only; the WAV is only read. |

**Audio files**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_open_audio` | Imports audio files as new clips. | Cannot be undone; the result says how to revert it. |
| `opentune_export_audio` | Writes a WAV of a clip, a track or the master mix. Never overwrites a file. | Does not change the project. `allow_dry` (export a clip whose analysis failed, uncorrected) only with your agreement. |

**Clips and notes**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_set_clip` | Sets the key and/or the pitch shift of a clip. | A key change cannot be undone (the result gives the call that restores it); a pitch shift is one undo step. |
| `opentune_autotune_range` | Runs OpenTune's AUTO on ranges of a clip. `dry_run` previews. | Marked destructive. Mode `notesOnly` replaces all notes and cannot be undone; it needs `replace_edited_notes`, only with your agreement. |
| `opentune_edit_notes` | Sets target pitch, shifts by cents, snaps to the scale, changes retune speed, vibrato and drift. `dry_run` previews. | One undo step. |
| `opentune_edit_timing` | Shifts or moves the time handles of a clip; `seed` places the first handles. | The `seed` operation cannot be undone. |
| `opentune_undo`, `opentune_redo` | Undo or redo the top step, if it is the step the call names. | After `UNDO_CONFLICT` the agent asks you. `force` only when you ask to undo a change that was not made through this server. |

**Arrangement and tracks**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_edit_arrangement` | Clips on the timeline: move, trim, gain, fade, split, merge, delete, copy. `dry_run` previews. | Marked destructive. Split, merge, delete and copy cannot be undone, so the agent asks you first; delete needs `confirm: true`. |
| `opentune_set_tracks` | Mute, solo, volume and colour of tracks; show hidden tracks; duplicate a track. | Mute, solo, volume and colour have no undo entry in OpenTune; the result gives the call that restores the old values. |
| `opentune_delete_track` | Deletes a track and its clips. | Marked destructive. Cannot be undone, and the later track ids move down by one. Needs `confirm: true`, only after you agreed to delete that track. |

**Playback and window**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_transport` | Play, pause, stop, seek, tempo, time signature, loop. | Tempo and time signature cannot be undone (the result gives the restoring call). Looping has no audible effect in the standalone app, and without an audio device nothing is heard. |
| `opentune_manage_ui` | Selects a clip (and can open it in the piano roll), switches between the arrangement view and the piano roll (closing the piano roll), closes dialogs, marks the first-run dialog as shown. | Marked destructive. Selecting a clip can make OpenTune generate its notes (no undo entry). A dialog that commits its value when it closes needs `accept_commit`, only with your agreement. Switching the view changes the view only and the result gives the call that switches back. Marking the first-run dialog as shown cannot be undone. |

**Projects and settings**

| Tool | What it does | Undo and your agreement |
| --- | --- | --- |
| `opentune_save_project` | Writes an autosave copy of the project (mode `autosave`), saves the project, or saves it as a new `.otproj` file. | Does not replace a different existing file. An autosave copy leaves the project file alone; a save that replaces the project file first keeps the old one in `<name>.oldversion`. |
| `opentune_save_project_overwrite` | Saves the project over a different, existing `.otproj` file. | Marked destructive. The old file is kept as an old version in the `<name>.oldversion` folder next to it (the newest 10), but it is no longer the project file. Needs `confirm: true`, only after you agreed to replace that file. |
| `opentune_open_project` | Opens a `.otproj` file and replaces the current project. | Marked destructive. Never saves: with unsaved changes it fails (`UNSAVED_CHANGES`) unless `discard_unsaved: true`, only with your agreement. Clears the undo history. |
| `opentune_set_settings` | Changes OpenTune's global settings (A4 tuning, hybrid mode, editing scheme, experimental features, vocoder weight, rendering priority, pitch model, audio device) or empties the recent-projects list. | Marked destructive. The settings belong to the OpenTune installation, not to the project, and have no undo entry; the result gives the previous values and the call that restores them. The recent-projects list cannot be refilled. |

### Your agreement

The tools marked destructive in their MCP annotations are `opentune_autotune_range`, `opentune_edit_arrangement`, `opentune_delete_track`, `opentune_manage_ui`, `opentune_open_project`, `opentune_quit`, `opentune_save_project_overwrite` and `opentune_set_settings`. The server's instructions tell the agent to get your explicit agreement, in the conversation, before any destructive or irreversible action, and a tool result never counts as agreement. The arguments that confirm such an action (`confirm`, `discard_unsaved`, `replace_edited_notes`, `accept_commit`, `allow_dry`, `allow_second_instance`, `force`) are set only after you agreed. If you want a second check, set your MCP client to ask before it runs these tools.

## How it works

```text
MCP client (for example Claude Desktop, Claude Code or Cursor)
   |  MCP over stdio
   v
opentune-mcp  (this repository, Node.js, MIT)
   |  OTCP: JSON-RPC 2.0, one JSON message per line, TCP on 127.0.0.1
   v
OpenTune Standalone with the control API  (synchain-oss/OpenTune, AGPL-3.0)
```

- **Two layers.** The control API runs inside OpenTune and speaks a small, versioned protocol, the OpenTune Control Protocol (OTCP). This server turns MCP tool calls into OTCP requests and the replies into readable results. The two are separate programs, so this repository contains no OpenTune code.
- **Off by default.** The control API is a build option. Even in a build that includes it, OpenTune opens it only when it is started with the API explicitly enabled.
- **Local only.** OpenTune listens on the literal address 127.0.0.1, on a port chosen by the operating system, and accepts requests only after a handshake with a random token created for each launch and stored in a per-user discovery file. This server opens no network port of its own; it talks to your MCP client over stdio.
- **Public specification.** The OTCP specification (JSON Schemas, examples and a threat model) is in `spec/otcp/v1/` in this repository, under the MIT License.

## Known limitations

- **Hybrid mode and small corrections.** OpenTune's preference "Hybrid Mode: Small corrections use DSP, large corrections use vocoder" is on by default. The part of a correction below 75 cents is applied by DSP pitch shifting instead of the vocoder, which is OpenTune's own design, and on real voices such a small correction can be barely audible. To make small corrections count, switch that preference off in OpenTune, or ask the agent to do it with `opentune_set_settings` (`processing.hybrid_mode`); it is a global setting of OpenTune, not of the project, so it stays off until someone switches it on again. See [Hybrid mode](docs/TROUBLESHOOTING.md#hybrid-mode).
- **Some edits cannot be undone.** Importing audio, changing the key of a clip and a time-grid `seed` cannot be undone. Deleting clips cannot be undone because of a defect in OpenTune (it frees objects that its own undo entry needs), and the agent treats a delete as irreversible even when a build reports an undo step for it. Splitting and merging clips cannot be undone on the test builds for the same reason; the merged upstream code is described as undoing them (not yet verified against a real build), and the result says which. Copying clips and deleting a track cannot be undone either. Mute, solo, volume, colour, tempo, time signature and the global settings have no undo entry in OpenTune. The result says so in its first sentence, the agent asks you before the destructive ones, and where there is a way back the result gives the call that restores the old state.
- **No autosave of its own.** OpenTune does not save by itself, and the undo history is not stored in the project file. The agent therefore writes an autosave copy of the project after each step (`<name>.autosave` next to the project file, the newest 10 kept). A copy never changes your project file, so the work in it survives when OpenTune closes or crashes, but the project file is updated only when you ask or agree. A test build older than specification `1.0.0-rc.8` cannot write copies: then ask the agent to save when you want to keep your work.
- **`RUNNING_WITHOUT_API` was only checked by hand.** The state of an official OpenTune that runs without the control API was verified manually, not by an automated test.
- **Read-only source folder.** An export without `path` goes next to the source file. When that folder is read-only the export fails with an error; it does not pick another folder. Give a writable `path`.
- **First launch needs a person.** The welcome dialog has to be answered once ([First launch](#first-launch)).
- **macOS is pre-release.** The macOS test build is for Apple silicon only, signed ad hoc and not notarized, so Gatekeeper asks for a manual approval on the first start ([Troubleshooting](docs/TROUBLESHOOTING.md#macos-first-start-blocked-by-gatekeeper)). The server's unit tests and its stdio smoke test run on a macOS runner in CI. The `opentune-beat-grid` skill (macOS universal2 analyzer) and the `opentune-lyrics-timeline` skill (Python 3.10 or later, Apple silicon) support macOS; `opentune-mcp doctor` marks the Windows-only Direct3D 12 check as not applicable there.
- **Not covered:** official OpenTune builds that lack the control API, Linux, the VST3/ARA plug-in, features that OpenTune's own window does not have, and drawing-style edits (drawing, stretching, splitting or merging notes, per-note EQ, hand-drawn curves).

## Relationship to OpenTune

- [OpenTune](https://github.com/YuFeng926/OpenTune) is an open-source AI pitch-correction app. OpenTune is a project of DAYA STUDIO and is licensed under AGPL-3.0. Its only official release channel is [YuFeng926/OpenTune](https://github.com/YuFeng926/OpenTune).
- The OpenTune author agreed to this approach, and the control API was merged into upstream OpenTune on 2026-11-16 ([YuFeng926/OpenTune#52](https://github.com/YuFeng926/OpenTune/pull/52)). It is added code that leaves OpenTune's behaviour unchanged while the API is off, and it is off by default (CMake option `OPENTUNE_ENABLE_CONTROL_API`). The source of the official releases 1.8.3 and 1.8.4 (the latest) contains it, switched off, so it is not an official OpenTune feature that you can get from a release. We developed it first in our fork, [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune); the fork is no longer maintained and publishes no new test builds, and the existing test builds stay. Specification `1.1.0` also describes the behaviour of the upstream code as it was merged, which has not been verified against a real build yet; upstream has since moved to protocol 2 (see [Status](#status)).
- This repository contains no OpenTune source code and no model weights.
- Until an official OpenTune release has the control API switched on, a build that offers it is an unofficial build: one of the existing test builds, or one made from upstream with the option switched on. It contains no model weights and uses the models from your official OpenTune installation.
- OpenTune MCP Server is a Synchain project, not an official OpenTune or DAYA STUDIO product.

## Documentation

- [docs/install.md](docs/install.md): setup for MCP clients, including the MCPB package
- [docs/features.md](docs/features.md) ([中文](docs/features.zh-CN.md)): what an agent can do with OpenTune, by purpose, with the tool behind each item, what can be undone, the companion skills and the known limits
- [docs/reference.md](docs/reference.md): tool reference, generated from the server
- [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md): which OpenTune versions, test builds and protocol versions work together, which capabilities each tool needs, and how long operations take
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) ([中文](docs/TROUBLESHOOTING.zh-CN.md)): errors, states and doctor checks, with fixes
- [docs/real-opentune-testing.md](docs/real-opentune-testing.md): running the end-to-end checks against a real OpenTune, and how to judge a run
- `spec/otcp/v1/`: the OTCP specification

## Contributing

Issues and pull requests are welcome, in English or Chinese. See [CONTRIBUTING.md](CONTRIBUTING.md) (in Chinese) and the [Code of Conduct](CODE_OF_CONDUCT.md). Every commit must be signed off (`git commit -s`, DCO). While the project is in pre-release, please open an issue before starting a larger change. Issues about the control API in [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune) and its test builds are tracked here too.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), never in a public issue. The local control channel, its token and file-path handling are in scope.

## License

[MIT](LICENSE) © 2026 Synchain. The OTCP specification in `spec/` is also MIT-licensed.

OpenTune is licensed under AGPL-3.0 and is not part of this repository. The models that OpenTune uses have their own licences, some of them non-commercial; none of them are distributed here.

## More from Synchain

- [synchain.ca](https://www.synchain.ca/): the Synchain website
- [synchain-oss/opentune-beats](https://github.com/synchain-oss/opentune-beats): OpenTune Beats, the beat and tempo analyzer that the `opentune-beat-grid` skill runs
- [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune): our fork of OpenTune, where the control API was first developed; it is archived and keeps the test builds
- [synchain-oss/synchain-cli](https://github.com/synchain-oss/synchain-cli): `@synchain/cli`, the Synchain command-line client
- [synchain-oss/synchain-bridge](https://github.com/synchain-oss/synchain-bridge): audio plugin (VST3/AU) that streams DAW audio to remote collaborators
- [synchain-oss/scvb](https://github.com/synchain-oss/scvb): Synchain Vocal Balancer, automatic pan and level balancing for vocal arrangements (VST3)
