# Lightsprint Claude Code Plugin

Claude Code plugin for Lightsprint — task management skills and workspace board integration.

> **Known limitation:** the plugin cannot connect to `https://app.lightsprint.ai` at the moment.
> `lightsprint connect` opens `/authorize-cli`, and the hosted app no longer serves that page (it returns 404).
> Every command that reads or changes workspace data needs this connection. See [Known limitations](#known-limitations).

## Prerequisites

- **Claude Code** CLI installed
- **Node.js >= 18** (for `npx lightsprint` and the first workspace connection)
- A **Lightsprint workspace** at [lightsprint.ai](https://lightsprint.ai)

## Quick Start

Install the plugin (one time):

```bash
npx lightsprint
```

Then, in a git repository with a GitHub `origin` remote, use any `/lightsprint:` command — the plugin opens your browser to connect on first use:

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

### Windows

```powershell
irm https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/scripts/install.ps1 | iex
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

Run the installer outside a GitHub repository to skip the workspace connection step. Inside one, the installer tries to connect through `/dev/tty`. Without a terminal, that step fails and the installer exits with status 1, but the plugin is already installed. You can connect later by running `/lightsprint:tasks`, which prompts you to authorize and pick a workspace.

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

---

## How It Works

### Skills (slash commands)

All skills operate on the connected workspace.

| Command | Description |
|---|---|
| `/lightsprint:tasks` | List tasks from the workspace board. Options: `--status backlog\|todo\|in_progress\|in_review\|done`, `--assignee <name>`, `--mine`, `--project <ids>`, `--stack <ref>`, `--limit N` |
| `/lightsprint:projects` | List projects in the workspace. Options: `--status active\|completed\|archived` |
| `/lightsprint:create <title>` | Create a new task. Options: `--description <text>`, `--complexity low\|medium\|high\|critical\|xxl`, `--status backlog\|todo\|in_progress\|in_review\|done`, `--project <id>`, `--stack <ref>` |
| `/lightsprint:update <id>` | Update a task. Options: `--title <text>`, `--description <text>`, `--status <status>`, `--complexity <level>`, `--assignee <name>`, `--unassign`, `--project <id>`, `--position N` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, complexity |
| `/lightsprint:delete <id>` | Delete a task permanently |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress, assigns it to you and shows full details |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session |
| `/lightsprint:link-pr` | Link a GitHub pull request to a task. Options: `--task <id>`, `--pr-url <url>`, `--force` |
| `/lightsprint:unlink-pr <id>` | Remove the linked pull request from a task |
| `/lightsprint:review-hub-signals <id>` | Show CI checks, reviews, comments and deployments for a task's linked pull request |
| `/lightsprint:merge <id>` | Merge a task's linked pull request, directly or through the GitHub merge queue |
| `/lightsprint:agent` | Launch or stop a cloud agent on a task |
| `/lightsprint:agent-settings` | Show the configured cloud agent providers and their default models |
| `/lightsprint:agent-create-pr` | Open a pull request from a cloud agent's working branch |
| `/lightsprint:ask` | Interact with Lightsprint read-only agent sessions. See `lightsprint session --help`. |

Stacks group tasks within a workspace. List them with `lightsprint stacks`, inspect one with `lightsprint stacks get <stackId|prefix|name>`, and target a stack on `tasks`/`create` via `--stack <ref>`.

The skills call the `lightsprint` CLI, which you can also run directly. Run `lightsprint help` for all commands, and `lightsprint describe <command>` for a command's parameters as JSON. Global flags are `--output json|text`, `--json`, `--fields <f1,f2>` and `--dry-run`.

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

### Claiming tasks

When you use `/lightsprint:claim`, the plugin:
1. Sets the Lightsprint task to `in_progress` and assigns it to you
2. Links it to the current Claude Code session, when the session daemon runs
3. Creates a Lightsprint task for each Claude Code task you then create in that session, and syncs its status on `TaskUpdate` and completion

### Hooks

The plugin registers these hooks in `hooks/hooks.json`:

| Hook | Purpose |
|---|---|
| `SessionStart`, `SessionEnd` | Start and stop the background session daemon |
| `UserPromptSubmit`, `Stop`, `TaskCompleted`, `SubagentStart`, `SubagentStop` | Send the event to the daemon |
| `PostToolUse` on `TaskCreate`, `TaskUpdate` | Sync Claude Code tasks to Lightsprint |
| `PostToolUse` on `Bash` | Detect `gh pr create` and ask the agent to link the new pull request |

### Known limitations

The hosted app no longer serves some endpoints that this plugin calls:

| Plugin feature | Missing endpoint |
|---|---|
| `lightsprint connect` and the first-use sign-in | `/authorize-cli` |
| `/lightsprint:claim` | `/api/tasks/{id}/claim` |
| `/lightsprint:current-task` and Claude Code task sync | `/api/cc-sessions/{id}/task` |
| `/lightsprint:agent`, `/lightsprint:agent-settings`, `/lightsprint:agent-create-pr` | `/api/tasks/{id}/cloud-agents/*`, `/api/cloud-agents/settings` |
| `lightsprint comment`, and the dependency flags of `create` and `update` | `/api/tasks/{id}/comments`, `/api/tasks/{id}/dependencies` |

---

## Plugin Structure

```
lightsprint-claude-code-plugin/
├── .claude-plugin/
│   ├── plugin.json             # Plugin manifest
│   └── marketplace.json        # Marketplace registry entry
├── hooks/
│   └── hooks.json              # Session lifecycle, activity, task sync and PR detection hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # CLI commands (exports cliMain)
│   ├── cc-start.js, cc-end.js  # SessionStart and SessionEnd hooks
│   ├── cc-event.js             # Sends hook events to the daemon
│   ├── cc-pr-created.js        # Detects `gh pr create`
│   ├── cc-daemon.js            # Background session daemon
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── deploy-tag.sh           # Cuts a release tag
│   ├── dev-local.sh, dev-restore.sh  # Switch to a local Lightsprint and back
│   ├── install.ps1             # Windows installer
│   ├── __tests__/              # bun tests
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── config.js           # Base URL, preferences + on-demand auth trigger
│       ├── connection.js       # Active workspace connection file
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── task-map.js         # CC↔LS task ID mapping
│       ├── status-mapper.js    # Status mapping logic
│       ├── options.js, output.js, schema.js, validate.js  # CLI flags, output, `describe` schemas, input checks
│       └── browser.js, cc-utils.js, filelock.js, sentry.js  # Shared helpers
├── skills/<name>/SKILL.md      # One folder per /lightsprint: command
├── pi-extension/               # The same integration for the pi coding agent
├── docs/                       # LOCAL_TESTING.md, plans and specs
├── npx-install.js              # `npx lightsprint` entry point (runs install.sh)
├── install.sh                  # One-line plugin installer
├── uninstall.sh                # Clean removal
├── CHANGELOG.md
├── package.json
└── README.md
```

The only npm dependency is `@sentry/node`, for crash reports. HTTP, crypto and file access use Node.js built-ins.

To test against a local Lightsprint, see [`docs/LOCAL_TESTING.md`](docs/LOCAL_TESTING.md).

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/config.json` | Base URL saved by the installer |
| `~/.lightsprint/preferences.json` | Preferences set with `lightsprint config` |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping |
| `~/.lightsprint/cc-sessions/` | Per-session daemon state |
| `~/.lightsprint/daemon.log` | Daemon and hook log |

Set `LIGHTSPRINT_CONFIG_DIR` to use a directory other than `~/.lightsprint`.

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

Check that `hooks/hooks.json` is being picked up and its hooks are registered. Hook activity goes to `~/.lightsprint/daemon.log`.
