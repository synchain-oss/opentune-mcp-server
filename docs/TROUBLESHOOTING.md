# Troubleshooting

Every result of `opentune_get_status`, and every tool error, carries a `nextStep` (`actor` is `agent` or `user`)
and a `url` that points to one of the sections below. Run `opentune-mcp doctor` to check the set-up without starting
the server; `opentune-mcp doctor --json` prints the same checks as JSON. For how long import, analysis, rendering and
export take, see [How long to wait](COMPATIBILITY.md#how-long-to-wait).

## Statuses of opentune_get_status

### Status READY

OpenTune runs with the control API and this server verified it. With several instances running, pass `instance_id` to
the other tools; the server never picks one on its own. A dialog that is open in the OpenTune window blocks every write
operation; then the result carries `blockedBy`, see [First launch dialog](#first-launch-dialog). Each instance also
carries `build` (what the build reports about its source) and `pairing` (whether it is one of the builds this version
of the server was checked with, taken from the discovery file; `instanceVerified` says whether `session.hello` confirmed
the instance behind it); a build that is not in the list adds an entry to `warnings` for a `READY` instance, which is a
warning and never a refusal, see [Checking the build you run](COMPATIBILITY.md#checking-the-build-you-run).

### Status NOT_READY

An instance announced itself but no session could be established yet. `reason` says why: `connect_failed`,
`hello_timeout`, `closed_during_hello`, `session_limit` and `shutting_down` usually pass, so check again after a few
seconds. `instance_unverified` (the process at the port is not the instance of the discovery file) and `auth_failed`
need a restart of OpenTune.

Two reasons come only from `opentune_launch`. `launch_timeout`: the OpenTune it started did not announce its control
API within 30 seconds. The process keeps running (this server never ends it); check the status again after a few
seconds instead of starting OpenTune again. `launch_unverified`: an instance announced itself for the start, but its
discovery file does not carry the launch nonce passed to the process, so this server does not use it. Ask the user
which OpenTune windows are open.

### Status PROTOCOL_MISMATCH

OpenTune speaks a control protocol version this server does not support. Update OpenTune or this server so that both
support protocol major 1. A build of upstream OpenTune from source since 2026-12-12, for example 1.8.4, speaks only
protocol 2, and no version of this server supports that yet. Updating does not help there: use one of the
[listed builds](COMPATIBILITY.md#which-opentune-build-goes-with-which-server) or a build from older upstream source.

### Status STARTING

An OpenTune process started less than 30 seconds ago and has not published its control API yet. With `reason`
`launch_pending`, it is a process that `opentune_launch` started (`processes` lists its pid); another call of
`opentune_launch` waits for it instead of starting a second one. Check again shortly; if the state turns into
`RUNNING_WITHOUT_API`, the build or the start option lacks the control API.

### Status RUNNING_WITHOUT_API

OpenTune runs, but without the control API: it was started without `--control-api` (or `OPENTUNE_CONTROL_API=1`), or
the build has no control API. A process that `opentune_launch` started and that has not announced its control API
within 30 seconds counts here too. Save your work, quit OpenTune, and start it again with `opentune_launch` (or
open `OpenTune-AI.cmd` in the folder of the test build yourself; `OpenTune.exe` opened directly has no control API).
A build that you made from source with the control API switched on has no such file: start it with the option
`--control-api`. `opentune_launch` starts nothing while such a process runs, and this server never closes OpenTune.

The server finds such a process by its name: `OpenTune.exe` on Windows, `OpenTune` on macOS (the executable inside the
app bundle, which the official app and the test build share). So on macOS the official OpenTune.app counts, and so does
the test build when it was opened by double-clicking `OpenTune-ctl.app`, which starts it without the control API. Quit
it and start the test build with `OpenTune-AI.command`, or with `opentune_launch`.

### Status NOT_RUNNING

The configured OpenTune build has the control API, but it is not running. `opentune_launch` starts it (see
[Starting OpenTune](#starting-opentune)); you can also start it yourself with
`OpenTune-AI.cmd` (macOS: `OpenTune-AI.command`) in the folder of the test build, which passes `--control-api`. Give a
build that you made from source that option yourself.

With `reason` `launch_exited`, the OpenTune that `opentune_launch` started exited before its control API became
available. Start it by hand to see what happens, and run `opentune-mcp doctor`. On macOS, a test build that Gatekeeper
blocks can end like this, or never announce itself (`launch_timeout`); see
[macOS: first start blocked by Gatekeeper](#macos-first-start-blocked-by-gatekeeper).

With `processes: null` and `nullReasons.processes` set to `not_listable` (in this state, `NO_API_BUILD` or
`NOT_INSTALLED`), the server could not list the running processes, so an OpenTune without the control API may still
be running. `opentune_launch` then starts nothing until the user confirms that no OpenTune runs (see
[OPENTUNE_NOT_AVAILABLE](#error-opentune_not_available)).

### Status NO_API_BUILD

`OPENTUNE_MCP_OPENTUNE_PATH` names an executable without an `opentune-control.json` for protocol major 1 next to it
(`reason`: `manifest_missing`, `manifest_too_large`, `manifest_invalid` or `protocol_mismatch`). The file must be a
UTF-8 JSON object of at most 8 KiB whose `protocolMajors` lists 1; other members are ignored. An official OpenTune release, which has no control API, lands here too. Configure a build with
the control API. `opentune_launch` never starts such an executable.

On macOS, with `manifest_missing`: the test build keeps `opentune-control.json` out of the app bundle (a file inside
`OpenTune-ctl.app/Contents/MacOS` would break the signature of the app), next to `OpenTune-AI.command` in the folder you
unpacked. So `OPENTUNE_MCP_OPENTUNE_PATH` must name `OpenTune-AI.command`, not the executable inside the app.
`opentune-mcp doctor` says so when it sees such a path (`OT_OPENTUNE_PATH`).

### Status NOT_INSTALLED

No OpenTune build with the control API is configured: `OPENTUNE_MCP_OPENTUNE_PATH` is not set
(`path_not_configured`), or does not name an existing executable by absolute path (`not_absolute`, `not_found`,
`not_a_file`). Set it in the MCP client's configuration for this server.

### Status WSL_UNSUPPORTED_RUNTIME

The server runs inside the Windows Subsystem for Linux and cannot reach OpenTune on Windows through `127.0.0.1`.
Configure the MCP client to start the server with Windows Node.js.

## Starting OpenTune

`opentune_launch` starts only the executable in `OPENTUNE_MCP_OPENTUNE_PATH`, and only when the checks of
[NOT_INSTALLED](#status-not_installed) and [NO_API_BUILD](#status-no_api_build) pass. Its only input is
`allow_second_instance`; nothing in a tool call changes the executable, its arguments or its environment. It passes
`--control-api`, a ready file, a random launch nonce and, when `OPENTUNE_MCP_DISCOVERY_DIR` is set, that directory
(`--control-api-dir=`), and waits up to 30 seconds for the instance whose discovery file carries the nonce. While it
waits, the folder `launching` in the discovery directory holds `<pid>.json` (the pid, the start time and a hash of the
nonce, never a token) and the ready file, so that `opentune_get_status` reports [STARTING](#status-starting) and
repeated or concurrent calls wait for the same start. It starts nothing when an instance with the control API already
runs (`alreadyRunning`; a second instance needs `allow_second_instance` and the user's explicit consent) or an OpenTune
without the control API runs. When the server cannot list the running processes, it cannot rule out the latter and
also starts nothing (error [OPENTUNE_NOT_AVAILABLE](#error-opentune_not_available), `reason`
`process_list_unavailable`). `allow_second_instance: true` is not idempotent: every call with it starts one more
instance once the earlier starts are done, so use it only once per consent. It never ends a process, also not after a
timeout.

On macOS the configured program is `OpenTune-AI.command` of the test build. The server starts that file directly, in
its folder, with the same options and arguments. The script is started without a terminal, so it replaces itself with
OpenTune (`exec`): the process the server started, and records in `launching`, is OpenTune itself. The folder of the
script is the working directory; the official app is not used for that, because OpenTune finds the installed models by
the path of the app (see [OT_MODELS_MISSING](#doctor-ot_models_missing)).

## Errors

The kinds of the OpenTune control protocol come first, then the kinds this server adds. `executed` false means the
request changed nothing; `null` means it is unknown whether it ran, so re-read the state before retrying a change.

### Error AUTH_FAILED

OpenTune refused the credentials from its discovery file, usually because it restarted. Check the status.

### Error PROTOCOL_MISMATCH

OpenTune speaks another protocol version. Update OpenTune or this server.

### Error SHUTTING_DOWN

OpenTune is closing. Check the status before doing anything else.

### Error INVALID_ARGUMENT

The arguments were rejected; `detail` says why. With reason `confirm_required` the operation is destructive and needs
the user's explicit consent. With reason `option_unavailable` (`opentune_set_settings`) the vocoder weight or the pitch
model is not one this installation offers; `detail` names the member and nothing was changed. Read the offered values
with `opentune_get_settings` (`processing.options`) and call again with one of them. A name is refused also when it
equals the current value but is no longer listed, for example when the weight file was removed. A test build of
`1.0.0-rc.5` does not know these members at all and answers with reason `invalid_params`
(see [Settings tools and the specification versions](COMPATIBILITY.md#settings-tools-and-the-specification-versions)).

### Error NOT_FOUND

The object no longer exists, or its id is out of date (ids change when a project is opened). Read the state again.
Finished jobs are kept for 30 minutes. The reason `content_unavailable` (specification `1.1.0`, the merged upstream
code) means a clip of an export was removed while the export ran, and `track_not_found` that a track slot was gone when
OpenTune carried out the change; read the project again and retry with what is left.

### Error NOT_READY

OpenTune is still analysing the audio or generating notes. Wait and retry. Reasons `f0_failed` and `f0_empty` do not
pass: the clip cannot be edited. `export_wait_timeout` comes only from OpenTune builds that limit how long an export
waits (the test builds); the merged upstream code waits without a limit, so give a job your own limit
(`opentune_get_job`). Where it has no render of a clip it fails at once with `render_unavailable`, which is marked not
retryable (do not repeat the call unchanged): check the clips, and tell the user if an export started later fails the same way.

### Error ANALYSIS_FAILED

OpenTune could not analyse the pitch of the audio.

### Error RENDER_FAILED

OpenTune could not render the corrected audio, also after one automatic retry. The reason `stretch_failed` (the merged
upstream code) means the time-stretched audio of a clip could not be rebuilt for an export; nothing was written, and
exporting again later may work.

### Error MODEL_UNAVAILABLE

A model or inference backend OpenTune needs is missing. Run `opentune-mcp doctor`.

Two reasons come from a change of the vocoder weight or the rendering priority (`opentune_set_settings`), which
OpenTune applies by a job that waits until the vocoder is ready again. What the job does when the vocoder does not take
the new values depends on the OpenTune build, so do not assume either behaviour: read the settings
(`opentune_get_settings`) to see which values are in effect, and look at `executed` of the error. The test builds take
the changes back in both cases and the result says so. `vocoder_not_ready` (retryable): the vocoder was still busy when
OpenTune's wait limit passed; wait a little, then call again, and run `opentune-mcp doctor` if it keeps happening. The
merged upstream code has no wait limit and never sends it. `vocoder_load_failed` (not retryable): the vocoder could not
load the new weight or backend, for example because the weight file is corrupt or incompatible; sending the same value
again does not help. The test builds put the previous settings back; the merged upstream code keeps the new values (the
error then carries a `committed_before_failure` result with the call that restores the previous ones), so tell the user
which values are in effect and check the models with `opentune-mcp doctor`. Two more reasons come from the merged
upstream code: `vocoder_weight_rejected` and `backend_change_rejected` mean that OpenTune refused to queue the change
(not retryable); the value stays as it was, except where `executed` says that another part of the call was kept.

### Error REVISION_CONFLICT

The object changed since it was read. Read it again and retry with the new revision.

### Error UNDO_CONFLICT

The undo history does not have the expected entry on top. Ask the user how to proceed.

### Error UNSAVED_CHANGES

The request would discard unsaved changes. Ask the user whether to save or discard them. From `opentune_quit` the
refusal is deliberate: the close button of the OpenTune window of the test builds quits without asking, this tool does not (the window of the merged upstream code asks, but the tool does not rely on that). The agent writes a copy first with
`opentune_save_project` (mode `autosave`; a project that was never saved has no file for a copy) and then asks the user:
save the project file (mode `save`, or `save_as` for a project that was never saved) and call `opentune_quit` again, or
give the changes up. Only when the user explicitly agrees to lose the changes, call it with `discard_unsaved: true`.
`opentune_open_project` gives the same error and the same way out.

### Error ALREADY_EXISTS

The target exists and replacing it was not allowed.

### Error BUSY

OpenTune is in use: a dialog is open, the user is dragging, or an import, export or project operation runs. Finish it
in OpenTune, then retry. With reason `modal_open` a modal dialog is open; the first one is usually the one-time welcome
dialog, see [First launch dialog](#first-launch-dialog). `opentune_manage_ui` with op `dismiss_dialogs` closes
dialogs like the Escape key; a dialog that commits its value when closed (the track-colour dialog) is closed only
with `accept_commit: true`, which needs the user's agreement. Closing a confirmation box cancels the action it asked
about, so ask the user before closing any dialog. With reason `job_in_progress` (from `opentune_quit`) a job that has
not finished, for example a settings change, would be ended by quitting: wait a few seconds and call again.

### Error TIMEOUT

OpenTune did not start the request before its deadline. Nothing changed; retry.

### Error CANCELLED

The job was cancelled. Its result lists any work it committed before it stopped.

### Error IO_ERROR

A file could not be read or written. An export without `path` is written next to its source file; when that folder is
read-only the export fails and the server does not choose another folder. Call `opentune_export_audio` again with a
`path` in a folder you can write to. With reason `backup_failed` (from `opentune_save_project` and
`opentune_save_project_overwrite`) the file that the save would have replaced could not be copied into its
`.oldversion` folder, so nothing was saved and that file is unchanged; see
[Autosave copies and old versions](#autosave-copies-and-old-versions). With reason `write_failed` from
`opentune_save_project` (mode `autosave`) the `.autosave` folder could not be made or written.

### Error UNSUPPORTED

OpenTune or this build does not offer the operation. With reason `capability_missing`, `detail` names the missing
capability; with `no_editor_window`, OpenTune is running without an editor window, so start OpenTune Standalone with its window and try again (the merged upstream code also gives it for track edits, transport, undo and redo, which work without a window on the test builds); with `undo_unsafe_build`, OpenTune cannot undo the top step safely: a clip delete, and on the test builds a clip split or merge; tell the user, do not force it; with `job_not_cancellable`, the job continues and can be followed with `opentune_get_job`. `opentune_manage_ui` with op `switch_view` needs the capability `ui.workspace`, which test builds before `1.0.0-rc.7` of the specification lack: switch the view in the OpenTune window (the arrangement view and piano roll buttons of the transport bar), or use a newer test build. `opentune_quit` needs the capability `app.quit`, which test builds before `1.0.0-rc.7` of the specification lack: write a copy with `opentune_save_project` (mode `autosave`), ask the user whether to save the project file, then ask the user to close the OpenTune window (on older OpenTune builds the window closes without asking about unsaved changes). `opentune_save_project` with `mode: autosave` needs the capability `project.copy`, which test builds before `1.0.0-rc.8` of the specification lack: no copy is written; remind the user to save the project when they want to keep their work, or use a newer test build.

### Error INTERNAL

An unexpected error in OpenTune or in this server. Errors of kinds this server does not know are handled the same way.
Check the status and re-read the state before retrying.

### Error OPENTUNE_NOT_AVAILABLE

No instance with the control API is running. Check the status and follow its next step.

From `opentune_launch` with `reason` `process_list_unavailable` (and `processes: null`, `nullReasons.processes`
`not_listable`, as in [NOT_RUNNING](#status-not_running)): the server could not list the running processes, so it
cannot tell whether an OpenTune without the control API already runs, and starting would open a second instance next
to it. Nothing was started. Make sure no OpenTune is running; only after the user has confirmed this, call
`opentune_launch` again with `allow_second_instance: true`. That is the only way past this check.

### Error MULTIPLE_INSTANCES

Several instances run and no `instance_id` was given. The error lists the instances; ask the user which one to use.

### Error INSTANCE_NOT_FOUND

The `instance_id`, or the instance part of a job id, names no running instance: it was closed or restarted. The
server does not switch to another instance; ask the user.

### Error INSTANCE_UNVERIFIED

The process listening at the announced port did not prove to be the instance of the discovery file (server proof,
instance id or process id differ). The server sends it nothing further. Save your work, quit OpenTune and start it again
with the control API on; which file to open is in [Status RUNNING_WITHOUT_API](#status-running_without_api).

### Error CONNECTION_LOST

The connection to OpenTune failed or closed. A request in flight may or may not have run; re-read the state before
retrying a change.

### Error REQUEST_TIMEOUT

OpenTune did not answer in time. The request may still run; re-read the state before retrying a change.

With reason `read_too_slow` (from `opentune_get_notes` with `output_path`) this server stopped reading pages because
the next one could end after a client has given up (40 seconds into the call). Nothing in OpenTune changed and no file
was written; read a narrower range (`from` and `to`) into several files, or call again when OpenTune is less busy.

### Error CONFIG_INVALID

The server's configuration is invalid, for example `OPENTUNE_MCP_DISCOVERY_DIR` or `OPENTUNE_DATA_DIR` is not an
absolute path, or the discovery directory cannot be read (`reason` `discovery_dir`; `opentune_launch` also reports
it when it cannot create its `launching` folder there). With `reason` `launch_failed`, the executable in
`OPENTUNE_MCP_OPENTUNE_PATH` passed the checks but the system could not start it; `detail` gives the system's error
code. Run `opentune-mcp doctor`.

## Doctor checks

### Doctor OT_NODE_VERSION

Node.js 22 or later is required.

### Doctor OT_WSL_RUNTIME

Inside WSL the server cannot reach OpenTune on Windows; run it with Windows Node.js.

### Doctor OT_DISCOVERY_DIR

The directory where OpenTune announces running instances must be readable. It does not exist until an OpenTune with
the control API has started once. `OPENTUNE_MCP_DISCOVERY_DIR` overrides it.

### Doctor OT_BUILD_PAIRING

Compares the OpenTune that is running with the builds that go with this version of the server (the record of
`compatibility.json` for the version of the server, or `unreleased` while a version is being prepared; the table in [COMPATIBILITY.md](COMPATIBILITY.md#which-opentune-build-goes-with-which-server)). It reads the
discovery files, like `OT_DISCOVERY_DIR`, so a file left behind by an OpenTune that crashed is listed too, and it starts
nothing. `pass` with "Not checked" means that no OpenTune with the control API has announced itself: start it and run the
doctor again. A line per instance gives the version, the commit, the tag and the label that the build reports (printable
ASCII, cut short), and says whether it is one of the builds that were checked, or listed but not checked with this version on this platform (both
`pass`), or not in the list or without a commit and a tag (`warn`). A warning is not an error: the server keeps working
with that build, and each tool reads what the build says. If something fails in a way that makes no sense, use a build
from the list; how a build is recognised is in
[Checking the build you run](COMPATIBILITY.md#checking-the-build-you-run).

### Doctor OT_OPENTUNE_PATH

`OPENTUNE_MCP_OPENTUNE_PATH` must be the absolute path of the OpenTune executable of a build with the control API,
with an `opentune-control.json` next to it. On macOS the test build keeps that file out of the app bundle (a file
inside it would break the signature), so it sits next to `OpenTune-AI.command` in the folder that holds
`OpenTune-ctl.app`: point the variable at `OpenTune-AI.command`, not at the executable inside the app. When the
variable names the executable inside an app bundle and the manifest is missing, the message says so.

### Doctor OT_NO_OFFICIAL_INSTALL

Whether an official OpenTune installation is present (Windows and macOS). On Windows the server reads the uninstall
entries in the registry, then looks in the usual install folders. On macOS it looks for `/Applications/OpenTune.app`
and reads the version from its `Info.plist` (`CFBundleShortVersionString`); nothing is started or installed. Not
finding one is a warning, not an error. The installation is never started by this server. On Windows, an OpenTune that
`opentune_launch` starts runs with the installation as working directory, so that a build without a models folder of
its own finds the installed models; without an installation, and always on macOS, the working directory is the folder
of the configured executable. On macOS the test build contains no models and takes them from the official app, so
install the official OpenTune for macOS (1.8.0 or later) in `/Applications` before you start the test build.

### Doctor OT_VERSION_UNSUPPORTED

The version of the official OpenTune installation (read from its uninstall entry on Windows, from `Info.plist` on
macOS) must be 1.7.9 or later on Windows and 1.8.0 or later on macOS (the first official macOS release). Older:
update OpenTune from the official release page. `warn` with "Not checked" means no installation was found or the check
does not apply on this system; `warn` with "Cannot tell" means the installation does not report a version.

### Doctor OT_MODELS_MISSING

The official installation needs this file, not empty: `fcpe.onnx`. (The note segmentation models in the `GAME` folder
are not checked: the code of OpenTune 1.8.2 does not use them and later official versions do not ship them.) On
Windows, OpenTune 1.8 and later keeps it in `%ProgramData%\OpenTune\Models`; 1.7.x keeps it in the `models` folder of
its install folder. On macOS the check follows the search order of the official app and uses the first of these
folders that exists: `/Applications/OpenTune.app/Contents/Resources/models`, `/Applications/OpenTune/models`,
`/Library/Application Support/OpenTune/models`. The check only looks at existence and size, never at the content. When
it fails, the message names the folder it looked in and the files that are missing: run the official installer again
(or repair the installation) so that it restores the models; on macOS, install the official app again. When the
installed version is unknown on Windows, both folders are tried and the result is a warning.

### Doctor OT_SIDECAR_INCOMPLETE

A test build comes as a zip with a `SHA256SUMS` file (lines of `<sha256>  <relative path>`) next to the executable (on
macOS, next to `OpenTune-AI.command` in the folder that holds the app; the paths in the list include the app
folder). `fail` means a file it lists is missing or its hash differs (the message names it), or the list cannot be read.
Delete the folder and unpack the whole zip again into an empty folder; do not copy single files over an older build.
`warn` ("Cannot verify") means there is no `SHA256SUMS`, which is normal for an executable you built yourself, and
the folder cannot be checked.

### Doctor OT_MODELS_SHADOWED

A `models` folder next to the executable is found before the installed models. A test build does not ship one, so
rename or delete it unless you put it there on purpose; the message says whether it holds all the required model
files. On macOS the check also looks at `Contents/Resources/models` of the app bundle the executable is in, and at
the `models` folders of every `.app` in the folder of the configured file, because the app bundle is searched before
the models of the official app.

### Doctor OT_D3D12_NOT_COPIED

A test build lists the Direct3D 12 runtime in `opentune-control.json` (`d3d12`) without bundling it. Without the file
OpenTune runs inference on the CPU, so this is a warning and copying is optional. Measured on a machine with an NVIDIA
GPU: without the copy the pitch analysis (F0) falls back to the CPU. Run the commands the check prints in PowerShell, which copy
`D3D12Core.dll` from the official installation to the `D3D12` folder next to the executable and print its SHA-256 hash
to compare with `opentune-control.json`; use the printed commands as they are, because they escape a path that contains
special characters. If the copied file has another hash (`fail`), delete the `D3D12` folder (back
to CPU) and copy it again from the official installation. `D3D12SDKLayers.dll` is the debug layer: do not copy it, and
delete it if it is there.
"Cannot tell" means the `d3d12` entry of `opentune-control.json` lists no files or has a hash that is not 64
hexadecimal characters, so nothing could be checked: unpack the test build again.

On macOS this check always reports `pass` with the text "Not applicable": the Direct3D 12 runtime is a Windows
component, so there is nothing to copy.

## macOS: first start blocked by Gatekeeper

The macOS test build is signed ad hoc and is not notarized, so Gatekeeper may refuse the first start: macOS says that
`OpenTune-AI.command` or `OpenTune-ctl.app` "cannot be opened because the developer cannot be verified" or "is
damaged", or `opentune_launch` returns `NOT_RUNNING` with reason `launch_exited` (the process ended right after the
start, because nothing could answer the dialog). This is expected for a downloaded, unsigned build and is not a fault
of this server, which never starts anything but the file you configured and never changes its attributes.

1. Unpack the zip into a folder you own (for example in your home folder) and keep the files together:
   `OpenTune-AI.command`, `opentune-control.json`, `SHA256SUMS` and `OpenTune-ctl.app`. Do not move the app out of the
   folder.
2. Allow the start once, by hand: in Finder, Control-click `OpenTune-AI.command`, choose Open and confirm. On macOS 15
   and later that shortcut is gone: try to open the file once, then open System Settings > Privacy & Security, scroll
   to the message about the blocked item and choose Open Anyway. The same applies if macOS blocks `OpenTune-ctl.app`
   afterwards. (The official OpenTune from the release page is a different app and is not affected.)
3. As an alternative, if you trust the download (first compare the output of `shasum -a 256 <zip>` with the SHA-256 on the release page), remove
   the quarantine attribute of the unpacked folder yourself: `xattr -dr com.apple.quarantine <the folder>`. This
   server never runs that command.
4. Start the test build once by hand to see that it opens, then run `opentune-mcp doctor` and ask the assistant to
   start OpenTune again. Point `OPENTUNE_MCP_OPENTUNE_PATH` at `OpenTune-AI.command` (see
   [Doctor OT_OPENTUNE_PATH](#doctor-ot_opentune_path)).

The test build needs macOS 13.3 or later on Apple silicon, and the official OpenTune 1.8.0 or later in
`/Applications` (see [Doctor OT_NO_OFFICIAL_INSTALL](#doctor-ot_no_official_install)).

## Claude Code mcp add fails in PowerShell

`claude mcp add` fails with `missing required argument 'commandOrUrl'` (or `'name'`). Two causes:

- In PowerShell, `claude` resolves to the `claude.ps1` that npm generates, and PowerShell drops a lone `--` before the
  program sees it, so the command to register is missing. Run `claude.cmd mcp add …` instead, which `opentune-mcp doctor
--client claude-code` prints on Windows. In cmd and on macOS and Linux, `claude` works.
- `-e` (`--env`) takes any number of values, so a name written after it is read as one more variable. The name
  (`opentune`) must come first, as the printed command has it.

## Skills in Codex, Antigravity and DSH

- **Codex answers without the skill.** By default Codex shows the model only the names of the skills. Run
  `codex features disable omit_skill_descriptions` once and start a new session, or name the skill in the request ("use the
  opentune-beat-grid skill").
- **OpenTune closes when Codex closes.** Codex ends the programs that its MCP servers started. Start OpenTune yourself (open
  `OpenTune-AI.cmd` in the folder of the test build; macOS: `OpenTune-AI.command`) and let
  the agent connect to it.
- **`dsh plugin` fails because pnpm is missing.** DSH installs plugins with pnpm: run `npm install -g pnpm`, open a new
  terminal and try again. If the message says that a profile bundle cannot be resolved, check that the address is in
  quotation marks and ends with `&path:/plugins/opentune`.
- **The agent cannot start OpenTune** (`NOT_INSTALLED`). These clients pass the path on from the environment. Set
  `OPENTUNE_MCP_OPENTUNE_PATH` for your user, then restart the client and the terminal it runs in.
- **A skill says that its analyzer or its models are not installed** although you installed them before. They are kept in
  `~/.opentune-mcp/beat-grid` and `~/.opentune-mcp/lyrics-timeline`. If yours are somewhere else, tell the agent the folder; the
  scripts take it as `--home`.

## First launch dialog

The first time OpenTune starts with a fresh data folder it shows a one-time welcome (onboarding) dialog. A person has to
answer it once in the OpenTune window. While it, or any other modal dialog, is open, every write operation fails with
[BUSY](#error-busy) and reason `modal_open`. `opentune_get_status` and `opentune_launch` read the window once when the
instance can report it and add `blockedBy` (`kind` `onboarding` or `dialog`, and a hint) to the result, with a summary
that says writes are refused until the dialog is closed; they do not say that everything is ready. `opentune_get_settings`
also reports whether onboarding was shown. Ask the user to answer the dialog, then retry. `opentune_manage_ui` can close
it like the Escape key: op `dismiss_onboarding` for the onboarding overlay (it also marks onboarding as shown, a global
setting that cannot be undone, so tell the user that OpenTune shows the welcome page and close it only after the user
agrees), op `dismiss_dialogs` for any other dialog. The server never presses a button of a dialog. If the window cannot
be read, `blockedBy` is null with the reason `unavailable` in `nullReasons`, and the status is still reported as ready.
An instance without the capability `ui.bridge` cannot report its window at all: `blockedBy` is null there with the
reason `capability_missing`, which does not mean that no dialog is open.

## Rendering backend and vocoder

`opentune_get_settings` (section `processing`) shows the rendering priority and the backend OpenTune uses now
(`processing.backend`). With `gpuFirst` OpenTune tries the GPU each time the vocoder loads and falls back to the CPU
when that fails, so the GPU is not guaranteed. An OpenTune that implements specification 1.0.0-rc.9 says so when it
happens right after a change: the result of a `prefs.set` call that changed the priority to `gpuFirst` and ended with
the backend `cpu` carries the warning `BACKEND_FALLBACK` (`data`: `requested`, `actual`), which
`opentune_set_settings` passes on. An older OpenTune says nothing. When the priority is `gpuFirst`, the backend is `cpu` and
the vocoder is loaded (`processing.vocoderReady` is true), the summary says so; a vocoder that is not loaded can still
report the backend from before, so nothing is concluded from it. To see why, read the log: `opentune_get_settings` with
sections `["log"]` and `log_lines` 30 shows
the lines about the backend. On Windows also run `opentune-mcp doctor`: it checks the Direct3D 12 runtime that a test
build lists in `opentune-control.json` (see [OT_D3D12_NOT_COPIED](#doctor-ot_d3d12_not_copied)). After a change of the
rendering priority, `opentune_set_settings` reads the backend once the job has ended and reports it in
`rendering_backend`; if the vocoder is still reloading after a short wait, it says so instead of guessing. If the vocoder
was not ready when the setting changed (right after the start, before the first render), OpenTune can finish the job
before the vocoder has loaded again, so a `cpu` read then is not proof of a fall back: `rendering_backend.confirmed` is
`false`, and the backend is only known after the next load. Read `opentune_get_settings` again once a render has run.

`vocoderReady: false` just after OpenTune starts is expected: the vocoder loads when the first render needs it, and the
summaries of `opentune_get_status`, `opentune_launch` and `opentune_get_settings` say so. They do not call it normal,
because `session.info` and `prefs.get` have no member that tells a vocoder that has not loaded yet from one that could
not load or is stuck. If it is still false after a render has run (an edit that has to be rendered, an export), tell the
user, and read the log (`opentune_get_settings` with sections `["log"]`) for the reason. A change of the vocoder weight
or the rendering priority fails with [MODEL_UNAVAILABLE](#error-model_unavailable) `vocoder_load_failed` when OpenTune
cannot load the new weight or backend.

## Hybrid mode

OpenTune's preference "Hybrid Mode: Small corrections use DSP, large corrections use vocoder" (in the Chinese interface
"混合模式:小修用dsp,大修用声码器") is on by default. The part of a correction smaller than 75 cents is applied by DSP pitch
shifting instead of the vocoder. That is OpenTune's own design, in its window as well as through this server, and on
real voices such a small correction can be barely audible. If small corrections must be clearly audible, switch the
preference off in OpenTune's preferences, or ask the agent to do it with `opentune_set_settings`
(`processing.hybrid_mode`). It is a global setting of the OpenTune installation, not of the project, so it stays off
until it is switched on again; the result of `opentune_set_settings` gives the call that restores the previous value.
The setting is reported as it was, in three places: `export.processing.hybridMode` in the result of
`opentune_export_audio`; `job.result.processing.hybridMode` in `opentune_get_job` when the export job has not finished
within the call; and the preference itself in the `processing` section of `opentune_get_settings`. Do not assume it.

## Autosave copies and old versions

Both folders sit next to the project file and are named after it without `.otproj`. `opentune_save_project` with
`mode: autosave` writes `<name>.autosave/<name>-autosave-0001.otproj`, `-0002` and so on, and keeps the newest 10; it
never touches the project file, the unsaved-changes mark or the list of recent projects, and writes only inside `<name>.autosave` (the copy and the
folder with its audio, `<name>-autosave-0001_Media` and so on: OpenTune names the audio folder of a project file after
the file, so in a build that implements specification 1.0.0-rc.9 every copy gets a folder of its own and none can replace the audio of another project). For the same
reason every copy holds a complete set of the project's audio, so the space taken by `<name>.autosave` is about the
size of the audio times up to 10; the server deletes the media folder of a copy together with the copy when it rolls the
copy away (see below). A build that implements the earlier specification (the test builds `synchain-test/v1.8.0-ctl.2` and `ctl.3`) does not give a copy a folder of its own: it puts the audio of all the copies into one shared folder, `<name>.autosave/Project_Media`, where a file of the same name is replaced and which the server never deletes. The protocol version on the wire does not tell the builds apart, so after a copy is written the server looks for its folder: `autosave.mediaFolder` is the folder of the copy when it exists, else the shared `Project_Media` (the summary then says that every copy shares it), else null with `nullReasons.mediaFolder` `media_folder_not_found`. A deleted copy that has no folder of its own is not a failure; `autosave.audioFoldersCouldNotRemove` counts the deleted copies whose own folder could not be deleted (the summary then says "The audio folders of N deleted copies could not be deleted."), apart from `autosave.couldNotRemove`, which counts the copies that could not be deleted. Every save that replaces a
project file first copies the old file into `<name>.oldversion/<name>-<YYYYMMDD-HHMMSS>.otproj` (local time, `-2`, `-3`
when the second is taken) and keeps the newest 10; when the newest old version already holds exactly the bytes of the
file to be replaced (a save right after a save that changed nothing), no new copy is made and the result says so
(`oldVersion.reused`). The server deletes only regular files in these two folders whose names match these patterns:
such a file counts as a copy or an old version and is deleted once it is beyond the newest 10, whoever put it
there. When it deletes a copy, it deletes the media folder of that copy too: the one folder whose name is the name of
the copy without `.otproj` plus `_Media`, and only the regular files directly in it (a sub-folder or a link in it stays,
and so does the folder then); a copy that could not be deleted keeps its folder. Other folders, links, files with any
other name, the media folders of the copies that stay, a media folder that belongs to no copy, the media folder this
server fills inside `<name>.oldversion` (see below) and the files of other projects are never touched. If OpenTune refuses the save, or reports that it changed nothing (`executed` is `false`, or the
refusal `confirm_required` of a different existing file), the project file is as it was, so the old version that was
just made is deleted again (an old version that was only reused is never deleted). When the save fails in any other way,
the old version is kept, because the project file may already have been partly written: it is then the way back. An
empty `<name>.oldversion` folder can remain after a refused save; the only folders the server deletes are the media
folders of the autosave copies it rolls away. To get earlier work
back, open the wanted file with `opentune_open_project`.

An autosave copy or an old version names its audio relative to the folder it is in, so it finds the audio only in a
media folder inside its own folder. A copy in `<name>.autosave` has one, which OpenTune fills. For an old
version, the server fills it: whenever an old version is made (or an existing one is reused), and before the save runs,
it copies the regular files of the media folder next to the file being replaced into the folder of the same name inside
`<name>.oldversion`. OpenTune names the media folder of a project file after it, `<name>_Media`. A project file that an
earlier OpenTune saved names its audio in a shared folder `Project_Media` instead; where there is no `<name>_Media`
folder, the server copies that one, into `<name>.oldversion/Project_Media`. The rule of the server is: a file is copied
only when it is missing there or older than its source; a newer file is never overwritten, nothing is deleted, and links
and sub-folders are skipped. With the audio there, an old version still opens after the original audio files (for
example in a downloads folder) were deleted. If the file being replaced has no media folder, nothing is done.

What is copied is the whole media folder, not only the audio that this project uses: telling which files a
project uses would mean reading the project file, which this server does not do. A `<name>_Media` folder holds the audio
of its project file alone, so nothing of other projects comes along. The `Project_Media` folder of an earlier OpenTune
is shared by all the project files in the same directory, so the audio of the other projects there is copied too, and
each project file has an `<name>.oldversion/Project_Media` of its own: with several project files in one directory, the
space taken multiplies by their number. Keep one project per folder to avoid that. The rolling of old versions never
touches the media folder there, so it only grows; delete it by hand if the old versions are no longer needed. A file
there is replaced by a newer source file of the same name, so an older old version then finds the newer audio under that
name.

The copy has a time limit of 15 seconds, so that the first save of a project with a lot of audio does not hold the save
up. The time is checked between files, so a single very large file can still take longer. When the limit is reached, the
files not tried yet are not copied and the save still happens: `oldVersion.media.timedOut` is `true`, those files are in
`oldVersion.media.notCopied` (and in `notCopiedCount`), and the result carries the warning line below and a sentence in
the summary. This is not a failure: the next save that replaces this project file copies the rest (only files that are
missing or older are copied), so saving once or twice more completes a large folder. Until then, that old version may
not find all of its audio once the original audio files are gone.

If some audio could not be copied (a full or read-only disk, or a file that is in use), the save still happens, and
`oldVersion.media.timedOut` is `false` unless the time ran out as well. The result then carries a warning line (code
`OLD_VERSION_MEDIA_NOT_COPIED`, `source: server`; it is the same line for a failure and for the time limit, with one
sentence for each) and a sentence in the summary, and `oldVersion.media.notCopied` lists the files (paths such as
`<name>_Media/1.wav`; the name of the media folder itself when the whole folder could not be read or made; `notCopiedCount` has the
full count). That old version may not find its audio once the original audio files are gone. Fix the cause (free space,
close the program that holds the file) and save again: the missing files are copied then. `oldVersion.media.copied`
counts the files that were copied by this save.

## Slow process discovery

On Windows the server reads the start time of OpenTune processes to tell a live instance from a stale discovery file.
The first such read after a cold start of PowerShell is sometimes slow, so finding an instance can take a few seconds
longer than usual. This is not an error; call again if a client gave up waiting.
