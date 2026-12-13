# Lightsprint Claude Code Plugin

Claude Code plugin for Lightsprint — task management skills and workspace board integration.

## Prerequisites

- **Claude Code** CLI installed
- **Node.js >= 18** (for `npx lightsprint` and the first workspace connection; the installer downloads a pre-compiled `lightsprint` binary for the CLI and hooks)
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

Defaults to `https://app.lightsprint.ai`. You can also pass it once with `lightsprint connect --base-url <url>`.

Set `LIGHTSPRINT_CONFIG_DIR` to keep the local files somewhere other than `~/.lightsprint`.

---

## How It Works

### Skills (slash commands)

All skills operate on the connected workspace. Task IDs can be a display ID (`LIG-024`), a bare task number (`24`) or a raw ID.

| Command | Description |
|---|---|
| `/lightsprint:tasks` | List tasks from the workspace board. Options: `--status backlog\|todo\|in_progress\|in_review\|done`, `--assignee <name>`, `--project <ids\|none>`, `--stack <ref>`, `--limit N`, `--offset N`, `--sort position\|updated_at\|created_at` |
| `/lightsprint:projects` | List projects in the workspace |
| `/lightsprint:create <title>` | Create a new task in the default stack. Options: `--description <text>`, `--status <status>`, `--complexity low\|medium\|high`, `--depends-on <ids>`, `--project <id>`, `--stack <ref>` |
| `/lightsprint:update <id>` | Update a task. Options: `--title <text>`, `--description <text>`, `--status <status>`, `--complexity <level>`, `--requires-schema-change`, `--assignee <name>`, `--position N`, `--add-dep <id>`, `--remove-dep <id>`, `--project <id>` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, dependencies, complexity |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress and shows full details |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session |
| `/lightsprint:comment <id> <text>` | Add a comment to a task |
| `/lightsprint:delete <id>` | Delete a task permanently |
| `/lightsprint:link-pr` | Link a GitHub pull request to a task |
| `/lightsprint:unlink-pr` | Remove a linked pull request from a task |
| `/lightsprint:merge` | Merge the GitHub pull request linked to a task (direct merge or merge queue) |
| `/lightsprint:review-hub-signals` | Show CI checks, reviews, comments and deployments for a task's linked pull request |
| `/lightsprint:agent` | Launch or stop a cloud agent on a task |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured and their default models |
| `/lightsprint:agent-create-pr` | Open a GitHub pull request from a cloud agent's working branch |
| `/lightsprint:ask` | Work with Lightsprint read-only agent sessions (`lightsprint session`) |

Stacks group tasks within a workspace. List them with `lightsprint stacks`, inspect one with `lightsprint stacks get <stackId|prefix|name>`, and target a stack on `tasks`/`create` via `--stack <ref>`.

### CLI

The skills call the `lightsprint` CLI, which you can also run directly. Besides the task commands above, it has:

| Command | Description |
|---|---|
| `lightsprint connect [--base-url <url>]` / `disconnect` | Connect to a workspace, or clear the connection |
| `lightsprint status` / `whoami` | Show the connected workspace and user |
| `lightsprint open` | Open the board in your browser |
| `lightsprint config get\|set\|delete\|list` | Manage preferences in `~/.lightsprint/preferences.json` (for example `link-pr.no-task-behavior`) |
| `lightsprint describe <command>` | Print a command's parameters, types and allowed values as JSON |
| `lightsprint upgrade` | Upgrade to the latest release |
| `lightsprint version` | Show version and build info |

Global flags: `--output json|text` (or `--json`), `--fields f1,f2` to return only some fields, and `--dry-run` to validate a change without calling the API. `create` and `update` also accept a raw request body with `--json-body '<json>'`.

### Sessions

`lightsprint session` manages read-only agent sessions (ADR 0027). It uses the `/sessions` and `/agent-sessions` endpoints. `lightsprint ask` remains as a deprecated alias for `lightsprint session`.

```bash
lightsprint session list
lightsprint session create --title "Review authentication"
lightsprint session send <sessionId> "How does auth work?"
lightsprint session events <sessionId>   # stored history; pass --follow for a live tail
lightsprint session get <sessionId>
lightsprint session cancel <sessionId>   # cancel the running turn
lightsprint session delete <sessionId>
```

### Claiming tasks

When you use `/lightsprint:claim`, the plugin:
1. Sets the Lightsprint task to `in_progress` and shows its details
2. If you confirm you want to start, creates a Claude Code task linked via `metadata: { lightsprint_task_id: "<LS task ID>" }`
3. Subsequent `TaskUpdate` calls on the Claude Code task automatically sync to the correct Lightsprint task

Only root tasks can be claimed. Claim a subtask's parent instead.

### Hooks

`hooks/hooks.json` registers these hooks. They skip silently when no workspace is connected.

| Hook | What it does |
|---|---|
| `SessionStart` | `lightsprint cc-start` starts a background daemon (`cc-daemon`) that streams session activity to Lightsprint over a WebSocket |
| `UserPromptSubmit`, `Stop`, `TaskCompleted`, `SubagentStart`, `SubagentStop` | `lightsprint cc-event` sends the event to the daemon |
| `PostToolUse` on `TaskCreate` / `TaskUpdate` | `lightsprint cc-event` syncs linked Claude Code tasks to Lightsprint |
| `PostToolUse` on `Bash` | `lightsprint cc-pr-created` detects `gh pr create` and asks the agent to link the new pull request |
| `SessionEnd` | `lightsprint cc-end` shuts the daemon down |

---

## Plugin Structure

```
lightsprint-claude-code-plugin/
├── .claude-plugin/
│   ├── plugin.json             # Plugin manifest
│   └── marketplace.json        # Marketplace registry entry
├── hooks/
│   └── hooks.json              # Session lifecycle, activity and task sync hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # Task, agent, merge, review-hub and session commands (exports cliMain)
│   ├── cc-start.js, cc-daemon.js, cc-event.js, cc-pr-created.js, cc-end.js  # Hook handlers and session daemon
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── deploy-tag.sh           # Cuts a release tag
│   ├── dev-local.sh, dev-restore.sh  # Switch to a local Lightsprint server with a source build, and back
│   ├── install.ps1             # Windows installer
│   ├── __tests__/              # bun test suites
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── config.js           # Connection, plugin config and preferences
│       ├── connection.js       # Active workspace connection file
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── cc-utils.js         # Session state, hook input and logging helpers
│       ├── options.js, output.js, schema.js, validate.js  # Global flags, output format, `describe` schemas, input validation
│       ├── task-map.js         # CC↔LS task ID mapping
│       ├── status-mapper.js    # Status mapping logic
│       ├── browser.js, filelock.js, sentry.js
├── skills/<name>/SKILL.md      # One folder per /lightsprint: skill (see the table above)
├── pi-extension/               # The same integration for the pi coding agent (see its README)
├── docs/                       # LOCAL_TESTING.md and design notes
├── install.sh                  # One-line plugin installer
├── npx-install.js              # `npx lightsprint` entry point (runs install.sh)
├── uninstall.sh                # Clean removal
├── CHANGELOG.md
├── package.json
└── README.md
```

The CLI uses Node.js built-ins for HTTP, crypto and files. Its only npm dependency is `@sentry/node`, for daemon crash reports. `bun build --compile` bundles it into the `lightsprint` binary.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping |
| `~/.lightsprint/preferences.json` | User preferences set with `lightsprint config` |
| `~/.lightsprint/cc-sessions/` | Per-session daemon state |
| `~/.lightsprint/daemon.log` | Daemon and hook log |

### Development

```bash
bun test          # Run the test suites in scripts/__tests__/
bun run build     # Compile the lightsprint binary (scripts/compile.sh)
bun run deploy:tag  # Cut a release tag
```

See [`docs/LOCAL_TESTING.md`](docs/LOCAL_TESTING.md) for end-to-end testing against a local Lightsprint.

---

## Uninstalling

```bash
curl -fsSL https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/uninstall.sh | bash
```

This removes the plugin, its marketplace entry, the plugin cache and the `lightsprint` binary. It also deletes everything in `~/.lightsprint` except `preferences.json`.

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

### Checking the daemon

```bash
tail -f ~/.lightsprint/daemon.log
```
