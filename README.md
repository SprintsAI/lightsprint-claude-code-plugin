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
| `/lightsprint:create <title>` | Create a new task. Options: `--description <text>`, `--complexity low\|medium\|high\|critical\|xxl`, `--status backlog\|todo\|in_progress\|in_review\|done`, `--stack <ref>` |
| `/lightsprint:update <id>` | Update a task. Options: `--title <text>`, `--description <text>`, `--status <status>`, `--complexity <level>`, `--assignee <name>`, `--unassign` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, complexity |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress and shows full details |
| `/lightsprint:current-task` | Get the task linked to the current Claude Code session |
| `/lightsprint:delete <id>` | Delete a task permanently |
| `/lightsprint:link-pr` | Link a GitHub pull request to a task. Options: `--task <id>`, `--pr-url <url>`, `--force` |
| `/lightsprint:unlink-pr <id>` | Remove the linked pull request from a task |
| `/lightsprint:merge <id>` | Merge the pull request linked to a task, directly or through the GitHub merge queue |
| `/lightsprint:review-hub-signals <id>` | Get CI checks, reviews, comments and deployments for a task's pull request. Option: `--refresh` |
| `/lightsprint:agent` | Launch or stop a cloud agent on a task (providers: `anthropic`, `cursor`, `codex`) |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured. Option: `--provider <provider>` |
| `/lightsprint:agent-create-pr` | Create a pull request from a cloud agent's branch. Options: `--task <id>`, `--provider <provider>`, `--agent-id <id>` |
| `/lightsprint:ask` | Interact with Lightsprint read-only agent sessions. See `lightsprint session --help`. |

Run `lightsprint describe <command>` for the full parameter list of a command.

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
│   ├── cc-start.js, cc-end.js  # SessionStart and SessionEnd hook handlers
│   ├── cc-event.js             # Sends session, task and subagent events to the daemon
│   ├── cc-pr-created.js        # Detects `gh pr create` and prompts the agent to link the PR
│   ├── cc-daemon.js            # Per-session process that streams events to Lightsprint
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── deploy-tag.sh           # Release tag script (`bun run deploy:tag`)
│   ├── dev-local.sh, dev-restore.sh  # Switch to and from a local build
│   ├── install.ps1             # Windows installer
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── config.js           # Plugin config, preferences, token resolution + on-demand auth trigger
│       ├── connection.js       # Reads and writes the active workspace connection
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── schema.js           # Command schemas for `lightsprint describe`
│       ├── validate.js         # Input validation
│       ├── task-map.js         # CC↔LS task ID mapping
│       └── status-mapper.js    # Status mapping logic
├── skills/<name>/SKILL.md      # One folder per /lightsprint:<name> command
├── pi-extension/               # Lightsprint extension for the pi coding agent
├── docs/                       # Local testing guide and design notes
├── npx-install.js              # Entry point for `npx lightsprint`
├── install.sh                  # One-line plugin installer
├── uninstall.sh                # Clean removal
├── package.json
└── README.md
```

The only npm dependency is `@sentry/node`, for crash reports. Everything else uses Node.js built-ins such as `fetch`, `crypto`, and `fs`.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/config.json` | Plugin configuration, such as the base URL set at install |
| `~/.lightsprint/preferences.json` | User preferences. The uninstaller keeps this file |
| `~/.lightsprint/task-map.json` | Claude Code to Lightsprint task ID mapping |
| `~/.lightsprint/cc-sessions/` | State of each Claude Code session |
| `~/.lightsprint/daemon.log` | Hook and daemon log |

Set `LIGHTSPRINT_CONFIG_DIR` to use a different folder. The uninstaller always cleans `~/.lightsprint`.

---

## Uninstalling

```bash
curl -fsSL https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/uninstall.sh | bash
```

This removes the plugin from Claude Code, the `lightsprint` binary, and everything in `~/.lightsprint` except `preferences.json`.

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
