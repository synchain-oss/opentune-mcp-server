<!--
SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
SPDX-License-Identifier: MIT
-->

# Compatibility

## Versions

| Part                           | Version                                                                                                                                                                                                                                                                                                                                      | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Official OpenTune installation | 1.7.9 or newer (macOS: 1.8.0 or newer)                                                                                                                                                                                                                                                                                                       | The oldest version supported; on macOS the first official release, 1.8.0, installed as `/Applications/OpenTune.app`. The side-car smoke test (the test build started next to an official installation) passes in CI with 1.7.9 in its default folder, 1.8.1 in its default folder and 1.8.1 in a custom folder.                                                                                                                                                                                                                          |
| Models                         | From the official installation                                                                                                                                                                                                                                                                                                               | The test build contains no models and no Direct3D 12 runtime. 1.7.9 must be installed in its default folder, because it keeps its models in its install folder; 1.8.1 keeps them in `%ProgramData%\OpenTune\Models`, so it can be installed anywhere. On macOS the test build uses the models of the official app, searched in the order of that app (`Contents/Resources/models` of the app, `/Applications/OpenTune/models`, `/Library/Application Support/OpenTune/models`). `opentune-mcp doctor` checks this (`OT_MODELS_MISSING`). |
| OpenTune build                 | An unofficial build with the control API: a test build from [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune) (the fork is no longer maintained and publishes no new builds; the ones that exist stay), or a build of upstream OpenTune, from source before 2026-12-12 (protocol 1), made with `OPENTUNE_ENABLE_CONTROL_API` | An official OpenTune release has no control API (1.8.3 and 1.8.4, the latest, contain the source of the control API merged upstream on 2026-11-16, switched off by default) and is reported as `NO_API_BUILD`. The test build has `opentune-control.json` next to `OpenTune.exe`, listing `protocolMajors` 1; on macOS it is next to `OpenTune-AI.command`, which is the file to configure.                                                                                                                                              |
| OTCP specification             | `1.1.0`, not released yet; the last release is `1.0.0` (wire version `1.0`, protocol major 1)                                                                                                                                                                                                                                                | The specification in `spec/otcp/v1/` of this repository. It describes both what a server that follows `1.0.0` does (the test builds) and the behaviour of the merged upstream code, which differs in places that the specification marks as "since 1.1". The test build and this server must both support protocol major 1; otherwise the status is `PROTOCOL_MISMATCH`.                                                                                                                                                                 |
| Node.js                        | 22 or later                                                                                                                                                                                                                                                                                                                                  | Not needed for the MCPB package.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Operating system               | Windows x64; macOS on Apple silicon (13.3 or later), pre-release                                                                                                                                                                                                                                                                             | macOS needs the macOS test build (`ctl.3` or later; not notarized, see [Gatekeeper](TROUBLESHOOTING.md#macos-first-start-blocked-by-gatekeeper)). Intel Macs and Linux: not supported. WSL: run the server with Windows Node.js.                                                                                                                                                                                                                                                                                                         |

### Which OpenTune build goes with which server

Every release of this server is checked with the OpenTune builds below, and the release notes of each version name the
ones that go with it. The list is generated from [`compatibility.json`](../compatibility.json), which is also what the
check at run time reads (see [Checking the build you run](#checking-the-build-you-run)). A build that is not in the
list may work, but nobody has checked it with that version of the server.

<!-- BEGIN GENERATED compatibility:table (from compatibility.json; run npm run compat:update) -->

| Server                       | OTCP specification    | OpenTune build                                                                                                                           | Verified       | Notes                                                                                                                                                                                                           |
| ---------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| unreleased (this repository) | `1.1.0`, not released | Test build `synchain-test/v1.8.0-ctl.3` (Windows x64, macOS Apple silicon)                                                               | on Windows x64 | End-to-end scenarios and protocol vectors were run. What differs: the points of specification rc.8 described below, and a new project starts at tempo 175 where five vectors expect 120. Not repeated on macOS. |
| unreleased (this repository) | `1.1.0`, not released | Test build `synchain-test/v1.8.0-ctl.2` (Windows x64)                                                                                    | not yet        | Verified with 0.2.0; this version has not been run against a real build yet, re-checked before release.                                                                                                         |
| unreleased (this repository) | `1.1.0`, not released | Upstream OpenTune, branch `standalone` at `86bf698`, built with the control API switched on (CMake option `OPENTUNE_ENABLE_CONTROL_API`) | not yet        | Described by specification 1.1.0, which was written from this source. Not yet verified against a real build.                                                                                                    |
| 0.2.0                        | `1.0.0-rc.8`          | Test build `synchain-test/v1.8.0-ctl.3` (Windows x64, macOS Apple silicon)                                                               | yes            | The same OpenTune and control interface as ctl.2, with a macOS package added (Apple silicon, not notarized).                                                                                                    |
| 0.2.0                        | `1.0.0-rc.8`          | Test build `synchain-test/v1.8.0-ctl.2` (Windows x64)                                                                                    | yes            | Implements specification 1.0.0-rc.8.                                                                                                                                                                            |
| 0.1.0                        | `1.0.0-rc.3`          | Test build `synchain-test/v1.8.0-ctl.1` (Windows x64)                                                                                    | yes            | The test build this release was made with. It implements specification 1.0.0-rc.3.                                                                                                                              |

<!-- END GENERATED compatibility:table -->

`synchain-test/v1.8.0-ctl.3` is the same OpenTune with the same control interface as `ctl.2`; it adds a macOS
package (Apple silicon, signed ad hoc), which this server supports (see the operating system above and
[install.md](install.md#macos-apple-silicon)). The specification in this repository is
now `1.0.0`, whose text is that of `1.0.0-rc.9` (see the records of [rc.9](contract-changes/20261031-spec-rc9.md)
and [1.0.0](contract-changes/20261101-spec-1.0.0.md)). The two builds above
implement `rc.8`; a test build that implements `rc.9` is not listed yet. Both have the wire version `1.0`, so the
version on the wire does not tell them apart, and this server does not guess: it reads the result it gets and, where a
sentence depends on the layout, looks at the file system. All tools work with the `rc.8` builds. What differs there,
as far as the text of `rc.8` and the builds show:

- **Media folders.** An `rc.8` build keeps the audio of all the project files of a directory in one folder,
  `Project_Media`, next to them, and the audio of all the autosave copies in `<name>.autosave/Project_Media`; an `rc.9`
  build uses `<name>_Media` and, for a copy, `<copy name>_Media`. After it writes an autosave copy the server looks for
  the folder of the copy and then for the shared one: `autosave.mediaFolder` names the one it finds, the summary says
  that a shared folder is shared by every copy, replaces files of the same name and is not deleted by the server, and
  when neither exists `mediaFolder` is null with the reason `media_folder_not_found`. Deleting a rolled copy deletes its
  own folder when it has one; having none is not an error. The sentence of a save names both layouts. The
  `mediaFolder` of the result of `save_as` and of the overwrite tool is likewise the folder found after the write:
  `<name>_Media` next to the file, else the `Project_Media` next to it, else null with the reason
  `media_folder_not_found` (a folder that cannot be looked into counts as not there, and the save is still reported as
  done); a save to the project's own file names no folder (null, reason `project_path_not_given`), because only
  OpenTune knows that path. The old versions copy `<name>_Media`, else `Project_Media` (see
  [Autosave copies and old versions](TROUBLESHOOTING.md#autosave-copies-and-old-versions)).
- **Showing a track (`opentune_set_tracks`, op `reveal`, OTCP `track.add`).** The tool description says "saved with
  the project, no undo", which is the `rc.9` behaviour. An `rc.8` build treats the number of visible tracks as view
  state: it returns the warning `NOT_PERSISTED` and the undo reason `not_persisted_state`, sends no `IRREVERSIBLE`, and
  leaves the project without unsaved changes (`dirty.after` stays as it was). The summary of a result is built from
  what the build returned, so it says what happened on that build; do not take the description as a statement about it.
  For the same reason `project.open` on an `rc.8` build does not restore a stored number of tracks or report
  `sideEffects.tracksRevealed`; it shows the tracks that hold clips.
- **`NOT_SAVED_IN_PROJECT`.** An `rc.8` build lists `visibleTrackCount` among the items, next to `undoHistory` and
  `preferences`, and the save tools say "which tracks are shown" for it; an `rc.9` build lists only the last two.
- **Warnings that only an `rc.9` build sends.** `BACKEND_FALLBACK` (a change to `gpuFirst` that ends on the CPU) and
  `ASIO_RATE_NOT_RESTORED`. An `rc.8` build says nothing in the first case (read `processing.backend`), and in the
  second a failed restoration of the ASIO sample rate fails `audio.set` with `IO_ERROR(device_open_failed)` and takes
  the switch back.
- **The tempo of a new project.** `ctl.3` starts a new project at 175 BPM, also with an empty data folder, where five
  vectors of `transport.set` expect 120. It is a start value of OpenTune and says nothing about the song: the
  `opentune-beat-grid` skill measures the tempo from the backing track.
- **`NOT_READY(export_wait_timeout)` for render blocks waiting for a delayed retry.** Only an `rc.9` build waits for
  them before an export and fails the export when they cannot be drained; the text of `rc.8` does not say that an
  export waits for them. The reason itself (analysis or rendering did not settle) exists in both.

## Upstream OpenTune with the control API

The control API was merged into upstream OpenTune on 2026-11-16 ([YuFeng926/OpenTune#52](https://github.com/YuFeng926/OpenTune/pull/52)).
It is off by default (CMake option `OPENTUNE_ENABLE_CONTROL_API`). The source of the official releases 1.8.3 and 1.8.4
(the latest, 2026-12-15) contains it, but the releases come without it, so a build that has it is still unofficial. The fork [synchain-oss/OpenTune](https://github.com/synchain-oss/OpenTune)
is no longer maintained and publishes no new test builds; `synchain-test/v1.8.0-ctl.1` to `ctl.3` stay, and they behave
as specification `1.0.0` says, so this server keeps working with them.

**Protocol 2 does not work with this server.** Upstream changed to protocol 2 on 2026-12-12
([`3d2e241`](https://github.com/YuFeng926/OpenTune/commit/3d2e241)): the tag of 1.8.3 still speaks protocol 1, the tag of
1.8.4 and the current `standalone` branch speak protocol 2. This server accepts only protocol 1. It does not start a build
that offers only protocol 2 ([`NO_API_BUILD`](TROUBLESHOOTING.md#status-no_api_build)), and reports
[`PROTOCOL_MISMATCH`](TROUBLESHOOTING.md#status-protocol_mismatch) when one is already running. This comes from reading
the code of both sides; no such build was run.

The rest of this section is about upstream source from before that change. Specification `1.1.0` (not released yet) describes the merged code besides the test builds. **It has not been verified
against a real build of the upstream code**: the text was written from its source, and the mock of this repository
follows it only in part (by default: the undo of split and merge and the accessibility member; the rest is behind test
hooks or not modelled). Where the two kinds of server differ, the server reads what the result says and does not guess from
the version, which is `1.0` on both (upstream before 2026-12-12). What a client may notice, as far as the text of `1.1.0` says:

- **Clip split and merge can be undone.** The result then carries an undo id (the tool says so), and
  `opentune_undo` takes it back. On a test build they cannot be undone and the result says that first. A clip
  delete is irreversible on both: the merged code may report an undo step for it that `edit.undo` still refuses, and
  `opentune_edit_arrangement` never presents it as a way back.
- **A failed settings job may keep its values.** On a test build, `MODEL_UNAVAILABLE(vocoder_load_failed)` and
  `vocoder_not_ready` mean the job took its changes back; the merged code has no wait limit (it never sends
  `vocoder_not_ready`) and keeps the new values when the vocoder cannot load them, so after such an error read the
  settings (`opentune_get_settings`) to see which values are in effect. Two reasons are new: `vocoder_weight_rejected`
  and `backend_change_rejected` (OpenTune refused to queue the change).
- **Export has no wait limit** in the merged code (no `export_wait_timeout` and no `export_stretch_dropped`); an export
  that cannot go on fails at once with `content_unavailable`, `render_unavailable` or `stretch_failed`. Use a limit of
  your own when you wait for a job.
- **Clip gain is not limited by OpenTune.** `opentune_edit_arrangement` refuses a gain above +12.04 dB (4 times the
  original level, the limit that a server of `1.0.0` clamped to, which mirrors the range of the track volume knob)
  before it sends anything, so the result is the same on both kinds of server.
- **A pitch shift can change the clip revision.** The tools take the next revision from the result of a write; a
  revision read before the shift can be stale afterwards.
- **`snapToScale` can leave an offset.** The target note is the same; how it splits into the base pitch and
  `offsetCents` is not part of the contract.
- **More writes can need an editor window.** In a window-less run the merged code also refuses track edits, transport,
  undo and redo with `UNSUPPORTED(no_editor_window)`.
- **`opentune_get_settings` shows `accessibilityModeEnabled`** when the build reports it (the member is left out
  otherwise). `opentune_set_settings` does not set it.
- **The window asks about unsaved changes** when it is closed. `opentune_quit` still refuses with
  `UNSAVED_CHANGES` unless the user agreed to lose them; a window that asks after the result can keep OpenTune running
  with its control interface stopped.

The record of the change, with the files it touches and how old and new clients and servers work together, is
[contract-changes/20261116-upstream-merged.md](contract-changes/20261116-upstream-merged.md).

## Checking the build you run

`opentune_get_status` and `opentune-mcp doctor` (check `OT_BUILD_PAIRING`) say which OpenTune build is running and
whether it is one of the builds that this version of the server was checked with: the record of
[`compatibility.json`](../compatibility.json) for the version of the server itself (the table above), or the record
named `unreleased` while a version is being prepared and has none. Both take what the build says about itself from the
discovery file that the build writes: its `appVersion`, the commit it was built from (`build.commit`), the tag of that
commit (`build.tag`) and its distribution label (`buildTag`). Nothing confirms those members: `session.hello` checks
only the `serverProof`, the `instanceId` and the `pid` of the instance behind the file, not what the file says about its
source. In `opentune_get_status` they are `instances[].build` and `instances[].pairing`. For an instance that is
`READY`, `session.hello` confirmed the instance (`pairing.instanceVerified` is `true`), and a build that is not listed
also adds an entry to `warnings` with a next step that points here. For any other instance, `instanceVerified` is
`false`, the pairing comes from the file alone (which may be one that a crashed OpenTune left behind), and no warning is
made for it.

A build is recognised by its commit (the table lists them) or by a tag that equals its `build.tag` or its `buildTag`.
The version alone never identifies a build: every test build reports `1.8.0`, and a build of upstream between two
releases reports the version of the next one. A build made from a git checkout reports its commit; one made from a
source archive reports a commit of 40 zeros and no tag, so it cannot be recognised.

| `pairing.status`      | What it says                                                                                                                   | Warning                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `tested`              | Listed, and this version of the server was run against a real build of it on the platform you use.                             | No.                                                        |
| `listed_not_verified` | Listed, but not yet verified against a real build on the platform you use (the column "Verified" names the platforms, if any). | No; the result says so.                                    |
| `not_listed`          | The build reports a commit or a tag that is not in the list.                                                                   | Yes: `BUILD_NOT_LISTED`; `OT_BUILD_PAIRING` is `warn`.     |
| `unidentified`        | The build reports neither a commit nor a tag, so it cannot be compared.                                                        | Yes: `BUILD_NOT_IDENTIFIED`; `OT_BUILD_PAIRING` is `warn`. |

It is a warning and never a refusal: the state stays `READY`, every tool works, and each tool reads what the build says
instead of guessing from a version. The warning is there so that a failure that makes no sense can be traced to the
build first; the fix is to use a build from the list. The check compares text that the build reports; a name or label
that reads like an instruction is shown as a value and nothing more.

## How long to wait

These times were measured on one Windows machine, with the GPU selected as DirectML but the pitch analysis (F0) running
on the CPU, and with hybrid mode off (see [Hybrid mode](TROUBLESHOOTING.md#hybrid-mode)). They show an order of
magnitude, not a promise: your machine will differ.

| Clip length | Import until F0 is ready | AUTO until the render is stable | Export       |
| ----------- | ------------------------ | ------------------------------- | ------------ |
| 8.5 s       | 0.2 s                    | 0.8 to 0.9 s                    | 30 to 60 ms  |
| 60 s        | 0.9 to 1.3 s             | 10 to 12.5 s                    | 0.1 to 0.3 s |
| 240 s       | 3.0 to 3.1 s             | 25.6 to 31.8 s                  | 0.6 to 0.7 s |

On a CI runner without a GPU (everything on the CPU), a 10 s clip took 1.7 to 3.6 s to import and analyse, a master
export took 3.3 to 4.6 s, and OpenTune took 2.3 to 2.5 s to start.

What this means for a client:

- `opentune_open_audio` and `opentune_export_audio` wait for at most `wait_seconds` (at most 30) and then return the id
  of a job that is still running. Follow it with `opentune_get_job` and its `wait_seconds` in a loop; do not rely on one
  call, and do not start the same import or export again while its job runs.
- A render that has not settled yet is not an error: read the status again and wait. On a machine without a GPU
  (CPU only), audio longer than the 240 s measured above may take longer than the table shows; that was not measured.
- After `opentune_launch`, allow about 30 seconds for OpenTune to announce itself (the tool waits that long itself).
  On Windows, finding an instance can take a few seconds more once (see
  [Slow process discovery](TROUBLESHOOTING.md#slow-process-discovery)).

## Capabilities of the test build

A build lists what it can do as capabilities (`capabilities` in the answer to `session.hello`). Every tool declares the
ones it needs. A build that lacks one answers the tools that need it with the error `UNSUPPORTED`, reason
`capability_missing`, and `detail` names the capability (see
[Error UNSUPPORTED](TROUBLESHOOTING.md#error-unsupported)); every other tool keeps working. Two tools take what a build
can give: `opentune_get_settings` returns a section it cannot read as `null` with the reason
`capability_missing:<capability>`, and `opentune_set_settings` asks only for the capabilities of the groups and members
you give it. A test build older than this server may therefore offer fewer tools than [reference.md](reference.md)
lists. A call of `opentune_set_settings` that names `editing_scheme`, `vocoder_weight` or `rendering_priority` also needs
`jobs.v1`, because OpenTune applies these by a job that the tool follows: on a build without `jobs.v1` the call is
refused with `UNSUPPORTED` before anything is sent, so no change is applied that the tool could not follow.

| Capability       | Tools that need it                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.v1`     | `opentune_get_status`, `opentune_launch`, `opentune_get_settings`                                                                                                                                                                                                                                                                                                                                                                         |
| `read.v1`        | `opentune_get_project`, `opentune_get_notes`, `opentune_get_clip_details`, `opentune_analyze_pitch`, `opentune_estimate_key` (with `clip`), `opentune_export_audio`, `opentune_save_project` (to find the project file), `opentune_set_clip`, `opentune_autotune_range`, `opentune_edit_notes`, `opentune_edit_timing`                                                                                                                    |
| `jobs.v1`        | `opentune_get_job`, `opentune_cancel_job`, and every tool that waits for a job: open, export, timing seed, save and open project, and `opentune_set_settings` when it names `editing_scheme`, `vocoder_weight` or `rendering_priority` (checked before it sends)                                                                                                                                                                          |
| `import.v1`      | `opentune_open_audio`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `export.v1`      | `opentune_export_audio`                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `edit.v1`        | `opentune_set_clip`, `opentune_autotune_range`, `opentune_edit_notes`                                                                                                                                                                                                                                                                                                                                                                     |
| `history.v1`     | `opentune_undo`, `opentune_redo`                                                                                                                                                                                                                                                                                                                                                                                                          |
| `timing.v1`      | `opentune_edit_timing`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `arrangement.v1` | `opentune_edit_arrangement`                                                                                                                                                                                                                                                                                                                                                                                                               |
| `tracks.v1`      | `opentune_set_tracks`, `opentune_delete_track`                                                                                                                                                                                                                                                                                                                                                                                            |
| `transport.v1`   | `opentune_transport`                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ui.bridge`      | `opentune_manage_ui` (the ops `focus_clip`, `dismiss_dialogs` and `dismiss_onboarding`)                                                                                                                                                                                                                                                                                                                                                   |
| `ui.workspace`   | `opentune_manage_ui`, the op `switch_view` only (it asks for this capability and not for `ui.bridge`). A build with `ui.bridge` and without `ui.workspace` answers `switch_view` with `UNSUPPORTED`, reason `capability_missing`, and a next step that asks the user to click the arrangement view or piano roll button in the OpenTune window. The capability is new in `1.0.0-rc.7`, so a test build of `1.0.0-rc.6` or older lacks it. |
| `project.copy`   | `opentune_save_project` with `mode: autosave` only; the other modes need `project.io`. The capability is new in `1.0.0-rc.8`, so a test build of `1.0.0-rc.7` or older lacks it: the mode answers `UNSUPPORTED`, reason `capability_missing`, before it sends a write, and a next step that tells the agent not to call it again and to remind the user to save the project when they want to keep their work.                            |
| `project.io`     | `opentune_save_project`, `opentune_save_project_overwrite`, `opentune_open_project`, and the `clear_recent` part of `opentune_set_settings`                                                                                                                                                                                                                                                                                               |
| `prefs.write`    | `opentune_set_settings` (the `processing` part)                                                                                                                                                                                                                                                                                                                                                                                           |
| `audio.device`   | `opentune_get_settings` (the `audio_device` section), `opentune_set_settings` (the `audio_device` part)                                                                                                                                                                                                                                                                                                                                   |
| `app.quit`       | `opentune_quit`. The capability is new in `1.0.0-rc.7`, so a test build of `1.0.0-rc.6` or older (such as the one of `0.1.0`) lacks it: there the tool answers `UNSUPPORTED`, reason `capability_missing`, before it sends anything, and a next step that asks the user to close the OpenTune window after the project is saved (the window closes without asking about unsaved changes).                                                 |

### Reference alignment was removed

OpenTune's upstream project has retired the experimental reference track and its AUTO Ref button, and the control
interface (specification `1.0.0-rc.7`) no longer reads, writes or reports it. This server therefore has no mode
`reference` in `opentune_autotune_range`, no `set_reference` in `opentune_edit_arrangement`, no `reference_align_mode`
in `opentune_set_settings` (and `opentune_get_settings` does not show it), and no reference section in
`opentune_get_clip_details`. The registry keeps the capability `reference.v1`, marked as retired; no server of
`1.0.0-rc.7` reports it and this server never uses it.

The test builds are based on a locked upstream version that still has the feature, so with them:

- The window still has the reference alignment.
- After the user binds a reference track in the window, its AUTO button runs the reference alignment.
- This server reports that truthfully through `autoModes.uiButtonRuns`: `opentune_get_clip_details` says that the AUTO
  button in the OpenTune window would now run reference alignment and that this server cannot run that mode. It never
  runs the reference alignment itself.
- Once the server and the test build follow the newer upstream (the final rebase), the feature no longer exists, and the
  AUTO button runs `regenerate` or `snapNotes` only.

An instance that follows `1.0.0-rc.6` or earlier still lists `reference.v1` among its capabilities and still reports the
reference alignment mode; this server ignores both, and never sends the removed members to such an instance, so every
other tool works with it as before.

## Settings tools and the specification versions

`opentune_get_settings` and `opentune_set_settings` follow `1.0.0-rc.7` of the specification (`prefs.get`, `prefs.set`).
The tools name their fields in snake_case, the specification in camelCase.

| Field of `processing` in the tools     | Member in `prefs.get` and `prefs.set` | Values and notes                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tuning_hz`                            | `tuningHz`                            | 400 to 500.                                                                                                                                                                                                                                 |
| `editing_scheme`                       | `editingScheme`                       | `openTune` or `openDyne`. Applied by a job.                                                                                                                                                                                                 |
| `hybrid_mode`                          | `hybridMode`                          | On or off.                                                                                                                                                                                                                                  |
| `experimental_features`                | `experimentalFeatures`                | On or off.                                                                                                                                                                                                                                  |
| `vocoder_weight`                       | `vocoderWeight`                       | One of `options.vocoderWeight` of `opentune_get_settings`. Applied by a job; every clip renders again once the weight has loaded.                                                                                                           |
| `rendering_priority`                   | `renderingPriority`                   | `gpuFirst` or `cpuFirst`. Applied by a job; it changes the backend, not the sound.                                                                                                                                                          |
| `f0_model`                             | `f0Model`                             | One of `options.f0Model` of `opentune_get_settings`.                                                                                                                                                                                        |
| `options` (in `opentune_get_settings`) | `processing.options` (`prefs.get`)    | The values `vocoder_weight`, `f0_model` and `rendering_priority` accept on this installation. A name outside the list is refused with `INVALID_ARGUMENT(option_unavailable)` and nothing is changed, also when it equals the current value. |

A call that changes the editing scheme, the vocoder weight or the rendering priority is handed to a job, which the tool
follows for `wait_seconds` like any other job. After a new vocoder weight the result says whether the clips render
again now (the vocoder was ready before the call, so the job waited for the weight to load) or after the weight has
loaded (it was not ready before the call, so the job did not wait, or that could not be read). Two
failures are specific to these jobs: `MODEL_UNAVAILABLE(vocoder_not_ready)` (the vocoder stayed busy past OpenTune's wait
limit; call again) and `MODEL_UNAVAILABLE(vocoder_load_failed)` (it could not load the new weight or backend; this does
not go away by calling again, see [Error MODEL_UNAVAILABLE](TROUBLESHOOTING.md#error-model_unavailable)). On a test
build OpenTune takes the changes back in both; the merged upstream code has no wait limit and keeps the new values after
`vocoder_load_failed`, so read the settings to see which values are in effect (see
[Upstream OpenTune with the control API](#upstream-opentune-with-the-control-api)). `opentune_get_settings` also shows the
accessibility mode (`accessibilityModeEnabled`) when the build reports it; `opentune_set_settings` does not set it.

What a test build of `1.0.0-rc.5` does, since both versions have the wire version `1.0` and the tools decide by
capabilities, not by version:

- `prefs.set` rejects the four new members as unknown parameters with `INVALID_ARGUMENT(invalid_params)`, and nothing is
  changed. The tool does not try to guess the version first.
- `prefs.get` reports no `processing.options`. `opentune_get_settings` then returns `options` as `null`, with the reason
  `not_reported` in `nullReasons` (or `capability_missing:read.v1` when the build cannot read at all), and the other
  members as before. A `null` there tells you that this build does not take the new members.
- The rest of the settings (tuning frequency, editing scheme, hybrid mode, experimental features, audio device, recent
  projects) works as before.
