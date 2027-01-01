// SPDX-FileCopyrightText: Copyright (c) 2026 Synchain
// SPDX-License-Identifier: MIT

// Default next steps of every error kind and every status of opentune_get_status, and the links to
// their sections in docs/TROUBLESHOOTING.md. A reason refines the step where the right action
// differs from the kind's default. Unit tests check that every kind, status and doctor check has
// a step and an anchor.

import { REASON_RETRYABLE } from './reason-retryable.js';
import type { NextStep } from './tool-error.js';

const DOCS = 'https://github.com/synchain-oss/opentune-mcp-server/blob/prod/docs/TROUBLESHOOTING.md';

/** Link to a section of docs/TROUBLESHOOTING.md (`error-<kind>`, `status-<state>`, `doctor-<id>`). */
export function troubleshootingUrl(anchor: string): string {
  return `${DOCS}#${anchor}`;
}

const COMPATIBILITY_DOCS = 'https://github.com/synchain-oss/opentune-mcp-server/blob/prod/docs/COMPATIBILITY.md';

/** Link to a section of docs/COMPATIBILITY.md (the list of OpenTune builds that go with each server version). */
export function compatibilityUrl(anchor: string): string {
  return `${COMPATIBILITY_DOCS}#${anchor}`;
}

const STATUS: NextStep = { actor: 'agent', tool: 'opentune_get_status', message: '' };
const agent = (message: string): NextStep => ({ actor: 'agent', message });
const user = (message: string): NextStep => ({ actor: 'user', message });

/**
 * How the user starts OpenTune with the control API ("start it with ..."). The test build brings a file for it; a build
 * from source does not. An official release has neither the file nor the control API, so the text must not fit it.
 */
export const START_WITH_CONTROL_API =
  'OpenTune-AI.cmd (macOS: OpenTune-AI.command) in the folder of the test build, or, for a build made from source with ' +
  'the control API switched on, with the option --control-api';
const status = (message: string): NextStep => ({ ...STATUS, message });

interface KindEntry {
  readonly retryable: boolean;
  readonly step: NextStep;
}

const k = (retryable: boolean, step: NextStep): KindEntry => ({ retryable, step });

const INTERNAL = k(false, status('Unexpected error. Check the status and re-read any state before retrying.'));

/** Every OTCP kind and every kind this server adds. */
const KINDS: Readonly<Record<string, KindEntry>> = {
  AUTH_FAILED: k(false, status('OpenTune refused the connection, probably because it restarted. Check the status.')),
  PROTOCOL_MISMATCH: k(
    false,
    user(
      'This OpenTune build speaks another control protocol version. Ask the user to update OpenTune or this server.',
    ),
  ),
  SHUTTING_DOWN: k(false, status('OpenTune is closing. Check the status before doing anything else.')),
  INVALID_ARGUMENT: k(false, agent('The arguments were rejected; correct them as the detail says and call again.')),
  NOT_FOUND: k(false, agent('The object no longer exists or the id is out of date. Read the current state again.')),
  NOT_READY: k(true, agent('OpenTune is still analysing the audio. Wait a few seconds and call again.')),
  ANALYSIS_FAILED: k(false, user('OpenTune could not analyse the pitch of this audio. Tell the user.')),
  RENDER_FAILED: k(false, user('OpenTune could not render the corrected audio. Tell the user.')),
  MODEL_UNAVAILABLE: k(false, user('A model OpenTune needs is missing. Ask the user to run "opentune-mcp doctor".')),
  REVISION_CONFLICT: k(
    false,
    agent('The object changed since it was read. Read it again, then retry with the new revision.'),
  ),
  UNDO_CONFLICT: k(false, user('The undo history is not as expected. Ask the user how to proceed; do not force it.')),
  UNSAVED_CHANGES: k(false, user('The project has unsaved changes. Ask the user whether to save or discard them.')),
  ALREADY_EXISTS: k(false, user('The target already exists. Ask the user for another target.')),
  BUSY: k(true, user('OpenTune is busy (for example a dialog is open). Ask the user to finish, then retry.')),
  TIMEOUT: k(true, agent('OpenTune did not start the request in time; nothing changed. Retry.')),
  CANCELLED: k(false, agent('The job was cancelled. Its result lists any work it committed before it stopped.')),
  IO_ERROR: k(false, user('A file could not be read or written. Tell the user which operation failed.')),
  UNSUPPORTED: k(false, user('OpenTune does not support this here. Tell the user; do not work around it.')),
  INTERNAL,
  OPENTUNE_NOT_AVAILABLE: k(false, status('No ready OpenTune instance. Check the status and follow its next step.')),
  MULTIPLE_INSTANCES: k(
    false,
    user('Several OpenTune instances are running. Ask the user which one to use, then pass its instance_id.'),
  ),
  INSTANCE_NOT_FOUND: k(
    false,
    user('That OpenTune instance is gone (closed or restarted). Ask the user before using another instance.'),
  ),
  INSTANCE_UNVERIFIED: k(
    false,
    user(
      'The process at the discovered port is not the OpenTune instance that announced it. Ask the user to restart ' +
        `OpenTune with ${START_WITH_CONTROL_API}.`,
    ),
  ),
  CONNECTION_LOST: k(
    true,
    status('The connection to OpenTune was lost; the request may or may not have run. Re-read state before retrying.'),
  ),
  REQUEST_TIMEOUT: k(
    true,
    status('OpenTune did not answer in time; the request may still run. Re-read state before retrying.'),
  ),
  CONFIG_INVALID: k(false, user('The server configuration is invalid. Ask the user to fix it as the detail says.')),
};

/** Steps that differ from the kind's default, by `<kind>/<reason>`. */
const REASONS: Readonly<Record<string, NextStep>> = {
  'INVALID_ARGUMENT/confirm_required': user(
    'This is destructive. Ask the user to confirm explicitly; only then call again with confirm: true.',
  ),
  'INVALID_ARGUMENT/target_is_loaded_media': agent(
    'The export path is a source or project media file, which an export never overwrites. Choose another file name.',
  ),
  'INVALID_ARGUMENT/audio_setting_unavailable': agent(
    'The instance does not offer this audio value (audio.get lists what it offers as available). Call ' +
      'opentune_get_settings with sections audio_device to read audio_device.available, then call again with one of its values.',
  ),
  'INVALID_ARGUMENT/option_unavailable': {
    actor: 'agent',
    tool: 'opentune_get_settings',
    args: { sections: ['processing'] },
    message:
      'The vocoder weight or pitch model is not one this installation offers (the detail names the member), and ' +
      'nothing was changed. Read the offered values with opentune_get_settings (processing.options), then call ' +
      'again with one of them.',
  },
  // Only older OpenTune builds send vocoder_not_ready (they limit the wait); the current one waits without a limit.
  'MODEL_UNAVAILABLE/vocoder_not_ready': agent(
    'OpenTune was still loading its vocoder when the wait ended. The job normally took its changes back, but ' +
      'read the settings with opentune_get_settings to see which values are in effect (the detail names a setting ' +
      'that another change kept, if any). Wait a little, then call again. If it keeps happening, ask the user to ' +
      'check the models with "opentune-mcp doctor".',
  ),
  // Older builds put the previous settings back; the current one keeps the new values, so the error alone does not say
  // which are in effect.
  'MODEL_UNAVAILABLE/vocoder_load_failed': user(
    'OpenTune could not load the new vocoder weight or backend, so retrying the same value does not help. Depending ' +
      'on the OpenTune build it put the previous settings back or kept the new ones: read the settings with ' +
      'opentune_get_settings to see which values are in effect, and tell the user. The weight file may be corrupt ' +
      'or incompatible; ask them to check the models with "opentune-mcp doctor".',
  ),
  'MODEL_UNAVAILABLE/vocoder_weight_rejected': user(
    'OpenTune refused to queue the change of the vocoder weight, so it was not made. Read the settings with ' +
      'opentune_get_settings to see which values are in effect, and tell the user. Retrying the same value does not help.',
  ),
  'MODEL_UNAVAILABLE/backend_change_rejected': user(
    'OpenTune refused to queue the change of the rendering priority, so the backend did not change. Read the ' +
      'settings with opentune_get_settings to see which values are in effect, and tell the user. Retrying the same ' +
      'value does not help.',
  ),
  'IO_ERROR/device_open_failed': user(
    'OpenTune could not open the audio device with the new setup and restored the previous one, so nothing changed. ' +
      'Ask the user to choose another output device or sample rate, or to close the program that holds the device, then retry.',
  ),
  'INVALID_ARGUMENT/track_capacity': agent(
    'There are not enough free tracks for this layout. Use fewer files, another layout or a track that has room.',
  ),
  'INVALID_ARGUMENT/dialog_commits_on_close': user(
    'Closing a dialog that is open would commit the value it shows (the track-colour dialog commits its colour). ' +
      'Ask the user whether to accept that; only after the user agrees, call opentune_manage_ui again with ' +
      'accept_commit: true. Otherwise the user can cancel the dialog in the OpenTune window.',
  ),
  'INVALID_ARGUMENT/target_track_occupied': agent(
    'The first hidden track slot already holds clips, so the copy has nowhere to go. Show that slot first with ' +
      'opentune_set_tracks (op reveal); a shown track keeps its clips. Then duplicate again: the copy goes to the ' +
      'next hidden slot.',
  ),
  'INVALID_ARGUMENT/track_limit': user(
    'Every track slot is already visible, so no track can be added or duplicated. Tell the user; a track the user ' +
      'no longer needs can be deleted with opentune_delete_track, only with explicit consent from the user.',
  ),
  'INVALID_ARGUMENT/last_track': agent('The only visible track cannot be deleted. Choose another track.'),
  'INVALID_ARGUMENT/track_hidden': {
    actor: 'agent',
    tool: 'opentune_get_project',
    message:
      'The track is hidden. Only visible tracks can be deleted; read the project for the visible track ids ' +
      '(track ids are positions and shift when a track is deleted).',
  },
  'REVISION_CONFLICT/arrangement_changed': {
    actor: 'agent',
    tool: 'opentune_get_project',
    message:
      'The arrangement changed since the arrangement_revision was read (clips or tracks moved, were added or ' +
      'removed). Nothing was deleted. Read the project again, check that the track id still names the track ' +
      'meant, then call again with the new arrangement_revision.',
  },
  'BUSY/modal_open': user(
    'A dialog is open in OpenTune. Ask the user to close it in OpenTune themselves, or to agree explicitly that you ' +
      'close it with opentune_manage_ui (op dismiss_dialogs). Closing a dialog can commit the value it shows (the ' +
      'track-colour dialog commits its colour), and closing a confirmation box cancels the action it asked about. ' +
      'Set accept_commit: true only after the user agrees.',
  ),
  // Only older OpenTune builds limit the wait of an export; the current one waits without a limit.
  'NOT_READY/export_wait_timeout': agent(
    'Analysis or rendering did not settle in time and nothing was written. Wait for OpenTune to finish, then export again.',
  ),
  'NOT_READY/render_unavailable': agent(
    'OpenTune had no render of a clip of this export and could not build one, so nothing was written. The error is ' +
      'marked not retryable, so do not repeat the call unchanged: check the clips with opentune_get_project, and tell ' +
      'the user if an export started later fails the same way.',
  ),
  'RENDER_FAILED/stretch_failed': user(
    'OpenTune could not rebuild the time-stretched audio of a clip of this export and wrote nothing. Tell the ' +
      'user; exporting again later may work.',
  ),
  'NOT_FOUND/content_unavailable': agent(
    'A clip of this export is no longer in the project (it was removed while the export ran), and nothing was ' +
      'written. Read the project with opentune_get_project, then export again with the clips that remain.',
  ),
  'ANALYSIS_FAILED/f0_failed': user(
    'Pitch analysis failed for a clip in this export. Tell the user; only if they agree to export it uncorrected, call again with allow_dry: true.',
  ),
  'RENDER_FAILED/render_chunk_failed': user(
    'OpenTune could not render part of the audio, even after a retry, and wrote nothing. Tell the user; exporting again later may work.',
  ),
  'BUSY/export_in_progress': user(
    'Another export is running in OpenTune (from the window or another client). Wait for it to end, then call again.',
  ),
  'NOT_FOUND/job_not_found': agent('The job is unknown or expired (finished jobs are kept for 30 minutes).'),
  'NOT_READY/f0_failed': user('Pitch analysis of this clip failed, so it cannot be edited. Tell the user.'),
  'NOT_READY/f0_empty': user('OpenTune found no singing in this clip, so it cannot be edited. Tell the user.'),
  'BUSY/job_in_progress': agent(
    'A job in OpenTune has not finished (for example a settings change or a time-grid job), and quitting would end ' +
      'it. Wait a few seconds and call again; if it does not clear, ask the user to look at the OpenTune window.',
  ),
  'BUSY/request_limit': agent('Too many requests at once. Wait for the pending ones, then retry.'),
  'BUSY/job_limit': agent('Too many jobs are running. Wait for one to finish (opentune_get_job), then retry.'),
  'BUSY/session_limit': user(
    'OpenTune already has the maximum number of control connections. Ask the user to close other clients.',
  ),
  'UNSUPPORTED/capability_missing': user(
    'This OpenTune build lacks the feature (see detail). Ask the user to update to a build that has it.',
  ),
  // Older builds refuse only the methods that open or change the window; the current one refuses any write that the
  // editor carries out (track edits, transport, undo and redo), so a write that worked before can fail with it.
  'UNSUPPORTED/no_editor_window': user(
    'OpenTune is running without an editor window. Ask the user to start OpenTune Standalone with its window and try again.',
  ),
  'UNDO_CONFLICT/history_empty': user('There is nothing to undo or redo here. Tell the user.'),
  'UNSUPPORTED/undo_unsafe_build': user(
    'This OpenTune build cannot undo or redo the top step safely (a clip delete, and on older builds a clip split ' +
      'or merge). Tell the user; they can decide in the OpenTune window. Do not force it.',
  ),
  'UNSUPPORTED/job_not_cancellable': agent(
    'This job cannot be cancelled now; it continues. Follow it with opentune_get_job.',
  ),
  'OPENTUNE_NOT_AVAILABLE/process_list_unavailable': user(
    'This server cannot list the running processes, so it cannot tell whether OpenTune already runs without the ' +
      'control API. Ask the user to make sure no OpenTune is running. Only after the user confirms, call ' +
      'opentune_launch again with allow_second_instance: true.',
  ),
  'CONFIG_INVALID/launch_failed': user(
    'The configured OpenTune executable could not be started (see detail). Ask the user to check ' +
      'OPENTUNE_MCP_OPENTUNE_PATH ("opentune-mcp doctor" checks it).',
  ),
};

/** The default next step, retryability and anchor kind of an error. Unknown kinds use INTERNAL. */
export function kindStep(
  kind: string,
  reason: string | null,
): { nextStep: NextStep; retryable: boolean; anchorKind: string } {
  const known = Object.hasOwn(KINDS, kind);
  const entry = (known ? KINDS[kind] : undefined) ?? INTERNAL;
  const refined = reason === null ? undefined : REASONS[`${kind}/${reason}`];
  const retryable = (reason === null ? undefined : REASON_RETRYABLE[`${kind}/${reason}`]) ?? entry.retryable;
  return { nextStep: refined ?? entry.step, retryable, anchorKind: known ? kind : 'INTERNAL' };
}

/** Kinds with a default step: the OTCP kinds and this server's own. */
export const KNOWN_ERROR_KINDS: readonly string[] = Object.keys(KINDS);
