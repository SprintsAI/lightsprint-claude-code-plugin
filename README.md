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

### Windows

On Windows, run the PowerShell installer:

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
| `/lightsprint:tasks` | List root tasks from the workspace board. Options: `--status <s1,s2>`, `--complexity low\|medium\|high`, `--assignee <name>`, `--mine`, `--unassigned`, `--deps has-dependencies\|has-no-dependencies\|has-dependents\|unblocked`, `--project <ids\|none>`, `--stack <ref>`, `--sort position\|updated_at\|created_at`, `--limit N`, `--offset N`, `--page-all` |
| `/lightsprint:projects` | List projects in the workspace. Options: `--status active\|completed\|archived` |
| `/lightsprint:create <title>` | Create a new task. Options: `--description <text>`, `--complexity low\|medium\|high`, `--status backlog\|todo\|in_progress\|in_review\|done`, `--project <projectId>`, `--stack <ref>`, `--depends-on <ids>`, `--parent <taskId>`, `--json-body <json>`, `--dry-run` |
| `/lightsprint:update <id>` | Update a task. Options: `--title <text>`, `--description <text>`, `--status <status>`, `--complexity low\|medium\|high`, `--requires-schema-change true\|false`, `--assignee <name>`, `--project <projectId>`, `--position <num>`, `--add-dep <taskId>`, `--remove-dep <taskId>`, `--json-body <json>`, `--dry-run` |
| `/lightsprint:get <id>` | Get full details of a task — title, status, description, todo list, related files, dependencies, complexity. Options: `--fields <f1,f2>` |
| `/lightsprint:claim <id>` | Claim a root task — sets it to in_progress and shows full details |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session (found from the session PID) |
| `/lightsprint:comment <id> <text>` | Add a comment to a task (max 10,000 characters) |
| `/lightsprint:delete <id>` | Delete a task permanently. Prefer `update --status done` for finished work |
| `/lightsprint:link-pr` | Link a GitHub PR to a task and set it to in_review. Options: `--task <taskId>`, `--pr-url <prUrl>`, `--force` |
| `/lightsprint:unlink-pr <id>` | Remove the linked PR from a task |
| `/lightsprint:merge <id>` | Merge the PR linked to a task (direct merge or GitHub merge queue). Options: `--dry-run` |
| `/lightsprint:review-hub-signals <id>` | Get PR signals (CI checks, reviews, comments, deployments) for a task's linked PR. Options: `--refresh` |
| `/lightsprint:agent` | Launch, stop or check settings for cloud agents (`anthropic`, `cursor`, `codex`) |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured and their default models. Options: `--provider <provider>` |
| `/lightsprint:agent-create-pr` | Create a GitHub PR from a cloud agent's working branch. Options: `--task <taskId>`, `--provider <provider>`, `--agent-id <id>` (all required) |
| `/lightsprint:ask` | Interact with Lightsprint read-only sessions. See `lightsprint session --help`. |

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

Other subcommands: `session cancel <sessionId>` cancels the running turn, and `session delete <sessionId>` deletes a session. `session messages` is deprecated. It dispatches to `send` (when content is given) or `events`.

Run `lightsprint session --help` for the full subcommand list.

### CLI reference

The skills call the `lightsprint` CLI. You can also run it directly. Run `lightsprint help` for the full usage, or `lightsprint <command> --help` for one command.

| Command | Description |
|---|---|
| `tasks`, `projects`, `stacks`, `stacks get <ref>` | List tasks, projects and stacks (see the skills table for flags) |
| `create`, `update`, `get`, `claim`, `comment`, `delete` | Task commands (see the skills table for flags). `create` aliases: `create-task`, `new`, `add` |
| `current-task --cc-pid <pid>` | Show the task linked to a Claude Code session |
| `link-pr --task <taskId> --pr-url <prUrl> [--force]` | Link a GitHub PR to a task |
| `unlink-pr <taskId>` | Remove the linked PR from a task |
| `merge <taskId>` | Merge the PR linked to a task |
| `review-hub signals <taskId> [--refresh]` | Get PR signals for a task's linked PR |
| `agent launch --task <taskId> [--task ...] --provider <provider>` | Launch a cloud agent. Options: `--model <model>`, `--base-ref <ref>`, `--branch <name>` (launch on an existing remote branch), `--environment-id <id>`, `--auto-merge`, `--no-auto-merge`, `--yes` |
| `agent stop --task <taskId> --provider <provider>` | Stop the active cloud agent for a task |
| `agent settings [--provider <provider>]` | Show cloud agent provider configuration |
| `agent create-pr --task <taskId> --provider <provider> --agent-id <id>` | Create a PR from a cloud agent's branch |
| `session <list\|create\|get\|send\|events\|cancel\|delete>` | Manage read-only sessions (see [Sessions](#sessions)) |
| `config <get\|set\|delete\|list> [key] [value]` | Manage preferences in `~/.lightsprint/preferences.json`. Known key: `link-pr.no-task-behavior` (`prompt` or `always-skip`) |
| `describe [command]` | Show accepted parameters, types and enum values as JSON |
| `whoami` | Show the connected workspace and authentication info |
| `status` | Show the connection status for the active workspace |
| `open` | Open the workspace board in your browser |
| `connect [--base-url <url>]` | Authorize and connect to a workspace |
| `disconnect` | Remove the active workspace credentials |
| `upgrade` | Download and install the latest release |
| `version` | Show version and build info |

Global flags: `--output json|text`, `--json` (shorthand for `--output json`), `--dry-run`, `--fields f1,f2` (implies JSON output), `--help`.

`agent launch --auto-merge` arms auto-merge: Lightsprint merges the PR when it reaches 100/100 readiness with green CI. If you pass neither `--auto-merge` nor `--no-auto-merge`, the launch keeps the task's current auto-merge setting.

### Claiming tasks

When you use `/lightsprint:claim`, the plugin:
1. Sets the Lightsprint task to `in_progress`
2. Creates a Claude Code task linked via `metadata: { lightsprint_task_id: "<LS task ID>" }`
3. Subsequent `TaskUpdate` calls on the Claude Code task automatically sync to the correct Lightsprint task

### Hooks and the daemon

`hooks/hooks.json` registers these Claude Code hooks. Each hook runs a `lightsprint` subcommand:

| Hook | Command | What it does |
|---|---|---|
| `SessionStart` | `lightsprint cc-start` | Checks for a connection, then starts a background daemon for the session |
| `SessionEnd` | `lightsprint cc-end` | Tells the daemon to shut down |
| `UserPromptSubmit`, `Stop`, `TaskCompleted` | `lightsprint cc-event` | Sends session activity to the daemon |
| `SubagentStart`, `SubagentStop` | `lightsprint cc-event` | Sends subagent activity to the daemon |
| `PostToolUse` (`TaskCreate`, `TaskUpdate`) | `lightsprint cc-event` | Syncs Claude Code task changes to the linked Lightsprint task |
| `PostToolUse` (`Bash`) | `lightsprint cc-pr-created` | Detects `gh pr create` and tells the agent to run the `link-pr` flow |

The daemon (`scripts/cc-daemon.js`) is one long-lived process per Claude Code session. It connects to the Lightsprint `/cc-ws` WebSocket and streams session events. It also runs a local HTTP server that receives events from the hook commands. It watches the Claude Code process and exits when that process ends. Hooks silently skip if no connection exists.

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
│   ├── cc-start.js             # SessionStart hook: starts the daemon
│   ├── cc-end.js               # SessionEnd hook: stops the daemon
│   ├── cc-event.js             # Activity hooks: forwards events to the daemon
│   ├── cc-pr-created.js        # PostToolUse (Bash) hook: detects new PRs
│   ├── cc-daemon.js            # Per-session daemon (WebSocket + local HTTP server)
│   ├── compile.sh              # Build script for lightsprint binary
│   ├── install.ps1             # Windows installer
│   ├── deploy-tag.sh           # Release tagging
│   ├── dev-local.sh            # Point the plugin at a local Lightsprint server
│   ├── dev-restore.sh          # Restore production config after dev-local.sh
│   ├── __tests__/              # Bun tests
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── browser.js          # Browser profile detection and URL opening
│       ├── cc-utils.js         # CC session helpers (logging, ports, session files)
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── config.js           # Workspace config loader + on-demand auth trigger
│       ├── connection.js       # Active workspace connection (connection.json)
│       ├── filelock.js         # Advisory file locking across processes
│       ├── options.js          # Global option parser (--output, --dry-run, --fields)
│       ├── output.js           # JSON and text output helpers
│       ├── schema.js           # Command schemas for `lightsprint describe`
│       ├── sentry.js           # Sentry crash reporting for the daemon
│       ├── status-mapper.js    # Status mapping logic
│       ├── task-map.js         # CC↔LS task ID mapping
│       └── validate.js         # Input validation helpers
├── skills/
│   ├── tasks/SKILL.md          # /lightsprint:tasks
│   ├── projects/SKILL.md       # /lightsprint:projects
│   ├── create/SKILL.md         # /lightsprint:create
│   ├── update/SKILL.md         # /lightsprint:update
│   ├── get/SKILL.md            # /lightsprint:get
│   ├── claim/SKILL.md          # /lightsprint:claim
│   ├── current-task/SKILL.md   # /lightsprint:current-task
│   ├── comment/SKILL.md        # /lightsprint:comment
│   ├── delete/SKILL.md         # /lightsprint:delete
│   ├── link-pr/SKILL.md        # /lightsprint:link-pr
│   ├── unlink-pr/SKILL.md      # /lightsprint:unlink-pr
│   ├── merge/SKILL.md          # /lightsprint:merge
│   ├── review-hub-signals/SKILL.md # /lightsprint:review-hub-signals
│   ├── agent/SKILL.md          # /lightsprint:agent
│   ├── agent-settings/SKILL.md # /lightsprint:agent-settings
│   ├── agent-create-pr/SKILL.md # /lightsprint:agent-create-pr
│   └── ask/SKILL.md            # /lightsprint:ask
├── pi-extension/               # pi extension (see pi-extension/README.md)
├── docs/                       # Local testing guide, plans and specs
├── install.sh                  # One-line plugin installer
├── uninstall.sh                # Clean removal
├── npx-install.js              # `npx lightsprint` installer
├── package.json
├── CHANGELOG.md
├── CLAUDE.md                   # Notes for agents working on this repo
└── README.md
```

The CLI uses Node.js built-ins (`fetch`, `crypto`, `fs`) for its own work. Its only npm dependency is `@sentry/node`, for crash reporting.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/task-map.json` | Claude Code ↔ Lightsprint task ID mapping |
| `~/.lightsprint/preferences.json` | User preferences set with `lightsprint config` |
| `~/.lightsprint/cc-sessions/` | Per-session daemon state |
| `~/.lightsprint/daemon.log` | Daemon log |

---

## pi extension

A [pi](https://github.com/badlogic/pi-mono) extension gives the same features in pi. See [`pi-extension/README.md`](pi-extension/README.md).

---

## Development

This repo uses [Bun](https://bun.sh) (version in `.bun-version`).

```bash
bun test          # Run the tests in scripts/__tests__/
bun run build     # Compile the lightsprint binary (scripts/compile.sh)
```

See [`docs/LOCAL_TESTING.md`](docs/LOCAL_TESTING.md) to test the plugin end-to-end against a local Lightsprint server.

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
