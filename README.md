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
| `/lightsprint:tasks` | List tasks from the workspace board. Options: `--status backlog\|todo\|in_progress\|in_review\|done`, `--stack <ref>`, `--limit N` |
| `/lightsprint:projects` | List projects in the workspace |
| `/lightsprint:create <title>` | Create a new task. Options: `--description <text>`, `--complexity low\|medium\|high`, `--status backlog\|todo\|in_progress\|in_review\|done`, `--stack <ref>` |
| `/lightsprint:update <id>` | Update a task. Options: `--title <text>`, `--description <text>`, `--status <status>`, `--complexity <level>`, `--assignee <name>` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, complexity |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress and shows full details |
| `/lightsprint:comment <id> <text>` | Add a comment to a task |
| `/lightsprint:ask` | Interact with Lightsprint read-only agent sessions. See `lightsprint session --help`. |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session, found by session PID |
| `/lightsprint:delete <id>` | Delete a task permanently |
| `/lightsprint:link-pr` | Link a GitHub pull request to a task. Options: `--task <id>`, `--pr-url <url>` |
| `/lightsprint:unlink-pr <id>` | Remove a linked pull request from a task |
| `/lightsprint:merge <id>` | Merge the pull request linked to a task. Supports direct merge and the GitHub merge queue |
| `/lightsprint:review-hub-signals <id>` | Show CI checks, reviews, comments and deployments for a task's linked pull request. Option: `--refresh` |
| `/lightsprint:agent` | Launch, stop or inspect cloud agents (`anthropic`, `cursor`, `codex`) on tasks |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured and their default models |
| `/lightsprint:agent-create-pr` | Open a GitHub pull request from a cloud agent's working branch |

Every command also accepts global flags: `--output json`, `--json '<body>'`, `--dry-run` and `--fields <a,b>`. Run `lightsprint describe <command>` to get a command's parameters as JSON.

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

### Claiming tasks

When you use `/lightsprint:claim`, the plugin:
1. Sets the Lightsprint task to `in_progress`
2. Creates a Claude Code task linked via `metadata: { lightsprint_task_id: "<LS task ID>" }`
3. Subsequent `TaskUpdate` calls on the Claude Code task automatically sync to the correct Lightsprint task

### Hooks

`hooks/hooks.json` registers these Claude Code hooks. They run silently and skip when no connection exists.

| Hook | Command | Purpose |
|---|---|---|
| `SessionStart` | `lightsprint cc-start` | Starts a per-session daemon (`cc-daemon`) that streams session activity to Lightsprint over WebSocket |
| `SessionEnd` | `lightsprint cc-end` | Shuts down the session daemon |
| `UserPromptSubmit`, `Stop`, `TaskCompleted`, `SubagentStart`, `SubagentStop`, `PostToolUse` (`TaskCreate`, `TaskUpdate`) | `lightsprint cc-event` | Forwards activity events to the daemon |
| `PostToolUse` (`Bash`) | `lightsprint cc-pr-created` | Detects `gh pr create` and prompts the agent to link the new PR to its task |

---

## Plugin Structure

```
lightsprint-claude-code-plugin/
├── .claude-plugin/
│   ├── plugin.json             # Plugin manifest
│   └── marketplace.json        # Marketplace registry entry
├── hooks/
│   └── hooks.json              # Session lifecycle + activity hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # Task, PR, agent, review-hub and session commands (exports cliMain)
│   ├── cc-start.js             # SessionStart hook: spawns the session daemon
│   ├── cc-daemon.js            # Per-session daemon: WebSocket to Lightsprint + local HTTP for hooks
│   ├── cc-event.js             # Activity hook: forwards events to the daemon
│   ├── cc-end.js               # SessionEnd hook: stops the daemon
│   ├── cc-pr-created.js        # Bash PostToolUse hook: detects new PRs
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── deploy-tag.sh           # Release tagging
│   ├── dev-local.sh / dev-restore.sh  # Local development helpers
│   ├── install.ps1             # Windows installer
│   ├── __tests__/              # bun test suites
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── browser.js          # Browser profile detection and URL opening
│       ├── cc-utils.js         # Session state files and daemon logging
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── config.js           # Base URL and connection resolution + on-demand auth trigger
│       ├── connection.js       # Active workspace connection file
│       ├── filelock.js         # Cross-process advisory file locks
│       ├── options.js          # Global flags (--output, --json, --dry-run, --fields)
│       ├── output.js           # JSON and human-readable output
│       ├── schema.js           # Schemas for `lightsprint describe`
│       ├── sentry.js           # Daemon crash reporting
│       ├── task-map.js         # CC↔LS task ID mapping
│       ├── status-mapper.js    # Status mapping logic
│       └── validate.js         # Input validation against hallucinated values
├── skills/<name>/SKILL.md      # One skill per /lightsprint:<name> command
├── pi-extension/               # Same integration for the pi coding agent (see pi-extension/README.md)
├── docs/                       # Local testing notes and design docs
├── install.sh                  # One-line plugin installer
├── npx-install.js              # `npx lightsprint` installer
├── uninstall.sh                # Clean removal
├── CHANGELOG.md
├── package.json
└── README.md
```

The CLI uses Node.js built-in `fetch`, `crypto` and `fs`. Its only npm dependency is `@sentry/node` for daemon crash reports.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping, keyed by session |
| `~/.lightsprint/cc-sessions/` | Per-session daemon state (port, Lightsprint session ID) |
| `~/.lightsprint/preferences.json` | User preferences set with `lightsprint config` |
| `~/.lightsprint/daemon.log` | Daemon and hook log |

Set `LIGHTSPRINT_CONFIG_DIR` to use a directory other than `~/.lightsprint`.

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

Check that `hooks/hooks.json` is being picked up and `PostToolUse` matchers are registered. Then follow the daemon log:

```bash
tail -f ~/.lightsprint/daemon.log
```
