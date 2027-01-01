# Contract change: client configuration for Codex, Antigravity, DSH and WorkBuddy

## Background

The skills and the plugin were made for Claude Code. They now install in Codex, Antigravity (agy), DSH and WorkBuddy as well,
and `opentune-mcp doctor --client` prints how, for each of them: first the plugin, which brings the server and the skills,
then the server alone. For WorkBuddy it prints the server and the skills as two steps, because its plugin page exists only for
some accounts. The text is what users copy and run, so it is compared byte for byte with golden files, like that
of the first three clients (`20261015-client-config-golden.md`).

## Files

| File                                        | Change                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/golden/client-config/codex-*.txt`     | New. The two `codex plugin` commands, the command that shows skill descriptions, a reminder to start OpenTune yourself, and the TOML block. |
| `test/golden/client-config/agy-*.txt`       | New. The `agy plugin install` command and the `agy mcp add` command.                                                                        |
| `test/golden/client-config/dsh-*.txt`       | New. The `dsh plugin` command and the entry for `~/.dsh/cordis.patch.yml`.                                                                  |
| `test/golden/client-config/workbuddy-*.txt` | New. The JSON for Add MCP, how to add the skills, and the marketplace address for accounts with a plugin page.                              |

Codex, Antigravity and DSH start `npx` themselves on Windows, so their snippets have no `cmd /c`. The Antigravity command
shows real paths, because it is run as printed; the configuration files show `~` unless `--full-paths` is given.

## Compatibility

New files only; no existing golden file changes. One output for an existing client does: on macOS and Linux, a path with `$`,
a backtick, `\`, `"` or `!` is now in single quotes in the `claude-code` command (and in that of `agy`), so that the shell does
not expand it. The output for `claude-desktop` and `cursor` does not change, and neither do the OTCP
specification (`spec/otcp/v1/`) and the instructions of the server. The tool catalog changes in one word, for another reason:
see `20261231-get-notes-skill-name.md`. The help text names the seven
clients, and the message for an unknown client lists them.
