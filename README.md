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
| `/lightsprint:update <id>` | Update a task: title, description, status, complexity, schema-change flag, assignee, position, or dependencies |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, complexity |
| `/lightsprint:claim <id>` | Claim a task — sets it to in_progress and shows full details |
| `/lightsprint:comment <id> <text>` | Add a comment to a task |
| `/lightsprint:delete <id>` | Delete a task permanently |
| `/lightsprint:current-task` | Get the task linked to the current Claude Code session (no task ID needed) |
| `/lightsprint:link-pr` | Link a GitHub pull request to a task |
| `/lightsprint:unlink-pr` | Remove a linked GitHub pull request from a task |
| `/lightsprint:merge` | Merge the GitHub PR linked to a task. Supports direct merge and the GitHub merge queue |
| `/lightsprint:review-hub-signals` | Get PR signals (CI checks, reviews, comments, deployments) for a task's linked PR |
| `/lightsprint:agent` | Launch, stop, or check settings for cloud agents (anthropic, cursor, codex) |
| `/lightsprint:agent-settings` | Check which cloud agent providers are configured and their default models |
| `/lightsprint:agent-create-pr` | Create a GitHub PR from a cloud agent's working branch |
| `/lightsprint:ask` | Interact with Lightsprint read-only agent sessions. See `lightsprint session --help`. |

Stacks group tasks within a workspace. List them with `lightsprint stacks`, inspect one with `lightsprint stacks get <stackId|prefix|name>`, and target a stack on `tasks`/`create` via `--stack <ref>`.

### Other CLI commands

The `lightsprint` binary also provides:

| Command | Description |
|---|---|
| `lightsprint open` | Open the connected workspace task board in the browser |
| `lightsprint config get\|set\|delete\|list` | Read or change plugin config |
| `lightsprint describe <command>` | Print a command's parameters as JSON |
| `lightsprint upgrade` | Upgrade the CLI and plugin |

### Sessions

`lightsprint session` manages read-only agent sessions (ADR 0027). It replaces the retired Ask thread API routes with `/sessions` and `/agent-sessions` endpoints; `lightsprint ask` remains as a deprecated alias for `lightsprint session`.

```bash
lightsprint session list
lightsprint session create --title "Review authentication"
lightsprint session send <sessionId> "How does auth work?"
lightsprint session events <sessionId>   # stored history; pass --follow for a live tail
lightsprint session get <sessionId>
```

Other subcommands: `cancel` and `delete`. Run `lightsprint session --help` for the full list.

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
│   └── hooks.json              # Session lifecycle, prompt, task, PR and subagent hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # CLI commands (exports cliMain)
│   ├── cc-start.js             # SessionStart hook
│   ├── cc-end.js               # SessionEnd hook
│   ├── cc-event.js             # Prompt, Stop, task and subagent event hook
│   ├── cc-pr-created.js        # PostToolUse(Bash) hook that detects new PRs
│   ├── cc-daemon.js            # Background daemon that syncs session events
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── deploy-tag.sh           # Release tagging
│   ├── dev-local.sh            # Local development setup
│   ├── dev-restore.sh          # Restore production config after dev-local.sh
│   ├── install.ps1             # Windows installer
│   ├── __tests__/              # bun tests
│   └── lib/                    # auth, client, config, connection, options, output,
│                               # schema, sentry, status-mapper, task-map and helpers
├── skills/                     # One SKILL.md per /lightsprint: command (17 skills)
├── pi-extension/               # Lightsprint extension for the pi coding agent
├── docs/                       # Plans, specs and LOCAL_TESTING.md
├── install.sh                  # One-line plugin installer
├── npx-install.js              # `npx lightsprint` installer
├── uninstall.sh                # Clean removal
├── CHANGELOG.md
├── package.json
└── README.md
```

The only npm dependency is `@sentry/node` for crash reporting. HTTP, crypto and file access use Node.js built-ins.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping |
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

Check that `hooks/hooks.json` is being picked up and its hooks are registered (`SessionStart`, `SessionEnd`, `UserPromptSubmit`, `Stop`, `TaskCompleted`, `PostToolUse`, `SubagentStart`, `SubagentStop`). Hook activity is logged to `~/.lightsprint/daemon.log`.
