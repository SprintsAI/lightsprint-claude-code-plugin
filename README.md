# Lightsprint Claude Code Plugin

Claude Code plugin for Lightsprint — task management skills and workspace board integration.

## Prerequisites

- **Claude Code** CLI installed
- **Node.js >= 18** (for built-in `fetch`)
- A **Lightsprint workspace** at [lightsprint.ai](https://lightsprint.ai)

## Quick Start

Install the plugin (one time):

```bash
npx lightsprint
```

Then use any `/lightsprint:` command — the plugin opens your browser to connect on first use:

```
/lightsprint:tasks
```

That's it. The first command auto-prompts for authorization and connects you to a Lightsprint workspace.

---

## Installation

### npx (recommended)

```bash
npx lightsprint
```

### Curl fallback

If you don't have npm/npx available, you can install via curl:

```bash
curl -fsSL https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/install.sh | bash
```

### Non-interactive install

If you're installing from a non-interactive environment (e.g., Claude Code, CI, or a script):

```bash
npx -y lightsprint
```

Or with curl:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/install.sh)" <<< $'Y\nY'
```

The plugin will be installed but the workspace connection step will be skipped. You can connect later by running `/lightsprint:tasks`, which prompts you to authorize and pick a workspace.

---

## Authentication

Authentication is **on-demand** — the first time you use a `/lightsprint:` command without an active connection, the plugin opens your browser to authorize. You pick a Lightsprint workspace, and tokens are saved locally. Tokens refresh automatically.

The active workspace is stored in a single connection file (`~/.lightsprint/connection.json`). All commands (`tasks`, `projects`, `stacks`, `create`, etc.) operate against that connected workspace. Hooks silently skip if no connection exists (they never prompt).

### Switching workspaces

Run `lightsprint connect` again to authorize and switch to a different workspace, or `lightsprint disconnect` to clear the active connection. Use `lightsprint status` / `lightsprint whoami` to see which workspace is currently connected.

### Optional: Custom base URL

For self-hosted Lightsprint instances:

```bash
export LIGHTSPRINT_BASE_URL=https://your-instance.example.com
```

Defaults to `https://app.lightsprint.ai`.

---

## How It Works

### Skills (slash commands)

All skills operate on the connected workspace.

| Command | Description |
|---|---|
| `/lightsprint:tasks` | List tasks from the workspace board. Options include `--status`, `--mine`, `--unassigned`, `--stack <ref>`, `--project <id>`, `--limit N` |
| `/lightsprint:projects` | List projects in the workspace |
| `/lightsprint:create <title>` | Create a new task. Options: `--description <text>`, `--complexity low\|medium\|high`, `--status <status>`, `--project <id>`, `--stack <ref>`, `--depends-on <ids>` |
| `/lightsprint:update <id>` | Update a task. Options: `--title`, `--description`, `--status`, `--complexity`, `--assignee`, `--project`, `--requires-schema-change`, `--add-dep`, `--remove-dep` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, dependencies, complexity |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress and shows full details |
| `/lightsprint:comment <id> <text>` | Add a comment to a task |
| `/lightsprint:delete <id>` | Delete a task permanently. Prefer `update --status done` for finished work |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session |
| `/lightsprint:link-pr` | Link a GitHub PR to a task. This sets the task to in_review and starts a PR review |
| `/lightsprint:unlink-pr <id>` | Remove a linked PR from a task |
| `/lightsprint:merge <id>` | Merge the PR linked to a task. Supports direct merge and the GitHub merge queue |
| `/lightsprint:review-hub-signals <id>` | Show CI checks, reviews, comments and deployments for a task's linked PR |
| `/lightsprint:agent` | Launch or stop cloud agents on tasks (`anthropic`, `cursor`, `codex`), or check their settings |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured and their default models |
| `/lightsprint:agent-create-pr` | Create a GitHub PR from a cloud agent's working branch |
| `/lightsprint:ask` | Interact with Lightsprint read-only agent sessions. See `lightsprint session --help`. |

Valid statuses are `backlog`, `todo`, `in_progress`, `in_review` and `done`. Run `lightsprint help` for every command and flag. Most commands accept `--output json`, `--dry-run` and `--fields f1,f2`.

The `review-hub scores` command is retired. Use `review-hub signals` instead.

Stacks group tasks within a workspace. List them with `lightsprint stacks`, inspect one with `lightsprint stacks get <stackId|prefix|name>`, and target a stack on `tasks`/`create` via `--stack <ref>`.

### Sessions

`lightsprint session` manages read-only agent sessions (ADR 0027). It replaces the retired Ask thread API routes with `/sessions` and `/agent-sessions` endpoints; `lightsprint ask` remains as a deprecated alias for `lightsprint session`.

```bash
lightsprint session list
lightsprint session create --title "Review authentication"
lightsprint session send <sessionId> "How does auth work?"
lightsprint session events <sessionId>   # stored history; pass --follow for a live tail
lightsprint session get <sessionId>
```

Run `lightsprint session --help` for the full subcommand list.

### Hooks

`hooks/hooks.json` registers these hooks. They run the `lightsprint` binary and skip silently when no connection exists.

| Hook | Command | Purpose |
|---|---|---|
| `SessionStart` | `lightsprint cc-start` | Start the background sync daemon |
| `SessionEnd` | `lightsprint cc-end` | Stop the daemon |
| `UserPromptSubmit`, `Stop`, `TaskCompleted`, `SubagentStart`, `SubagentStop` | `lightsprint cc-event` | Send session activity to the daemon |
| `PostToolUse` on `TaskCreate` / `TaskUpdate` | `lightsprint cc-event` | Send task changes to the daemon for sync |
| `PostToolUse` on `Bash` | `lightsprint cc-pr-created` | Detect `gh pr create` and tell the agent to run the link-pr flow |

### Claiming tasks

When you use `/lightsprint:claim`, the plugin:
1. Sets the Lightsprint task to `in_progress`
2. Creates a Claude Code task linked via `metadata: { lightsprint_task_id: "<LS task ID>" }`
3. Subsequent `TaskUpdate` calls on the Claude Code task automatically sync to the correct Lightsprint task

---

## Plugin Structure

```
lightsprint-claude-code-plugin/
├── .claude-plugin/
│   ├── plugin.json             # Plugin manifest
│   └── marketplace.json        # Marketplace registry entry
├── hooks/
│   └── hooks.json              # Session lifecycle + task sync hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # Task management commands (exports cliMain)
│   ├── cc-start.js             # SessionStart hook
│   ├── cc-end.js               # SessionEnd hook
│   ├── cc-event.js             # Activity and task sync hook
│   ├── cc-pr-created.js        # PR detection hook
│   ├── cc-daemon.js            # Background sync daemon
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── install.ps1             # Windows installer
│   └── lib/                    # auth, client, config, connection, schema, validate, output, task-map, status-mapper, sentry, ...
├── skills/<name>/SKILL.md      # One directory per /lightsprint:<name> skill
├── pi-extension/               # Same integration for the pi coding agent (see pi-extension/README.md)
├── install.sh                  # One-line plugin installer
├── npx-install.js              # `npx lightsprint` installer
├── uninstall.sh                # Clean removal
├── CHANGELOG.md
├── package.json
└── README.md
```

The CLI uses Node.js built-in `fetch`, `crypto` and `fs`. Its only npm dependency is `@sentry/node` for error reporting.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/config.json` | Plugin config, such as a custom `baseUrl` |
| `~/.lightsprint/preferences.json` | User preferences |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping |
| `~/.lightsprint/cc-sessions/` | Per-session state for Claude Code sessions |
| `~/.lightsprint/daemon.log` | Sync daemon log |

### Environment variables

| Variable | Purpose |
|---|---|
| `LIGHTSPRINT_BASE_URL` | Lightsprint server URL. Defaults to `https://app.lightsprint.ai` |
| `LIGHTSPRINT_CONFIG_DIR` | Config directory. Defaults to `~/.lightsprint` |
| `LIGHTSPRINT_NO_BROWSER` | Set to `1` to stop the CLI opening a browser for authorization |
| `LIGHTSPRINT_DEBUG` | Print debug output from the hooks |

---

## Uninstalling

```bash
curl -fsSL https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/uninstall.sh | bash
```

This removes the plugin from Claude Code and clears the active workspace connection in `~/.lightsprint/connection.json`.

---

## Troubleshooting

### Token expired / refresh failed

Use any `/lightsprint:` command — the plugin will re-prompt for authorization if the refresh token has expired.

### Hook not firing

Verify the plugin is loaded:

```bash
claude --debug
```

Check that `hooks/hooks.json` is being picked up and `PostToolUse` matchers are registered.

### Inspect sync activity

```bash
tail -f ~/.lightsprint/daemon.log
```
