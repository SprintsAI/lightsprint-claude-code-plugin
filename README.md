# Lightsprint Claude Code Plugin

Claude Code plugin for Lightsprint — task management skills and workspace board integration.

## Prerequisites

- **Claude Code** CLI installed
- **Node.js >= 18** for `npx lightsprint` (`package.json` `engines`). The installed `lightsprint` CLI is a standalone binary and needs no Node.js runtime.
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

`install.sh` supports macOS and Linux only. On Windows, run the PowerShell installer (`scripts/install.ps1`):

```powershell
irm https://raw.githubusercontent.com/SprintsAI/lightsprint-claude-code-plugin/main/scripts/install.ps1 | iex
```

### Upgrading

```bash
lightsprint upgrade
```

The CLI also tells you to run `lightsprint upgrade` when the server answers `410 Gone` for a retired route.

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

All skills operate on the connected workspace. Each skill is a thin wrapper around a `lightsprint` CLI command (see `skills/<name>/SKILL.md`).

| Command | Description |
|---|---|
| `/lightsprint:tasks` | List tasks from the workspace board. Options: `--status <s1,s2>`, `--complexity`, `--assignee <name>`, `--mine`, `--unassigned`, `--deps <filter>`, `--project <id\|none>`, `--stack <ref>`, `--sort <field>`, `--limit N`, `--offset N` |
| `/lightsprint:projects` | List projects in the workspace. Options: `--status active\|completed\|archived` |
| `/lightsprint:create <title>` | Create a task in the workspace default stack. Options: `--description`, `--complexity low\|medium\|high`, `--status backlog\|todo\|in_progress\|in_review\|done`, `--project <id>`, `--stack <ref>`, `--depends-on <ids>`, `--parent <taskId>`, `--json-body <json>`, `--dry-run` |
| `/lightsprint:update <id>` | Update a task. Options: `--title`, `--description`, `--status`, `--complexity`, `--requires-schema-change true\|false`, `--assignee <name>`, `--project <id>`, `--position <n>`, `--add-dep <id>`, `--remove-dep <id>`, `--json-body <json>`, `--dry-run` |
| `/lightsprint:get <id>` | Get full details of a task: title, status, description, todo list, related files, dependencies, complexity. Options: `--fields <f1,f2>` |
| `/lightsprint:claim <id>` | Claim a task: set it to `in_progress`, assign it and link it to the Claude Code session |
| `/lightsprint:current-task` | Show the task linked to the current Claude Code session (found by session PID, no task ID needed) |
| `/lightsprint:comment <id> <text>` | Add a comment to a task |
| `/lightsprint:delete <id>` | Delete a task permanently. Prefer `update --status done` for finished work |
| `/lightsprint:link-pr` | Link a GitHub PR to a task. Options: `--task <id>`, `--pr-url <url>`, `--force` (move a PR already linked to another task) |
| `/lightsprint:unlink-pr <id>` | Remove the linked GitHub PR from a task |
| `/lightsprint:merge <id>` | Merge the GitHub PR linked to a task. Merges directly, or adds the PR to the GitHub merge queue when the repo uses one. Options: `--dry-run` |
| `/lightsprint:review-hub-signals <id>` | Show PR signals for a task's linked PR: CI checks, reviews, comments, deployments. Options: `--refresh` |
| `/lightsprint:agent` | Launch, stop or check settings for cloud agents (`anthropic`, `cursor`, `codex`). `launch` options: `--task <id>` (repeatable), `--provider`, `--model`, `--base-ref`, `--environment-id`, `--auto-merge` / `--no-auto-merge`, `--yes` |
| `/lightsprint:agent-settings` | Show which cloud agent providers are configured and their default models. Options: `--provider <p>` (also lists environments) |
| `/lightsprint:agent-create-pr` | Create a GitHub PR from a finished cloud agent's branch. Options: `--task <id>`, `--provider <p>`, `--agent-id <id>` |
| `/lightsprint:ask` | Work with read-only Lightsprint sessions: list, create, get, send, events, cancel, delete. Backed by `lightsprint session` |

Stacks group tasks within a workspace. List them with `lightsprint stacks`, inspect one with `lightsprint stacks get <stackId|prefix|name>`, and target a stack on `tasks`/`create` via `--stack <ref>`.

### CLI commands

The skills call the `lightsprint` CLI. You can also run it directly:

| Command | Purpose |
|---|---|
| `tasks`, `projects`, `stacks` | List tasks, projects and stacks |
| `create`, `update`, `get`, `delete` | Manage tasks |
| `claim`, `current-task`, `comment` | Work on a task |
| `link-pr`, `unlink-pr`, `merge` | Manage a task's GitHub PR |
| `review-hub signals` | Show CI, review and comment signals for a task's PR |
| `agent launch\|stop\|settings\|create-pr` | Manage cloud agents |
| `session` | Manage read-only sessions |
| `connect`, `disconnect`, `status`, `whoami`, `open` | Manage the workspace connection |
| `config`, `describe` | Read or set CLI preferences, and print a command's parameters as JSON |
| `upgrade`, `version`, `help` | Upgrade the CLI, show build info, show help |

Aliases: `rm` and `remove` → `delete`, `link` → `link-pr`, `unlink` → `unlink-pr`, `ask` → `session` (deprecated), `ls` and `list` → `tasks`, `show` and `view` → `get`, `edit` → `update`, `new` and `add` → `create`.

Global flags: `--output json|text` (or `--json`), `--dry-run`, `--fields f1,f2`. Run `lightsprint --help` or `lightsprint <command> --help` for details.

`review-hub scores` is removed. It fails locally with a `gone` error. Use `review-hub signals` instead.

### Sessions

`lightsprint session` manages read-only sessions. `lightsprint ask` is a deprecated alias for it.

```bash
lightsprint session list
lightsprint session create --title "Review authentication"
lightsprint session send <sessionId> "How does auth work?"   # returns the dispatch status; read the reply with `get`
lightsprint session events <sessionId>   # stored history; pass --follow for a live tail
lightsprint session get <sessionId>
```

Run `lightsprint session --help` for the full subcommand list.

### Hooks

The plugin registers these Claude Code hooks in `hooks/hooks.json`. Hooks skip silently when no workspace is connected.

| Hook | Command | Purpose |
|---|---|---|
| `SessionStart` | `lightsprint cc-start` | Start the session daemon (`cc-daemon.js`), which streams session events to Lightsprint |
| `SessionEnd` | `lightsprint cc-end` | End session tracking |
| `UserPromptSubmit`, `Stop`, `TaskCompleted`, `SubagentStart`, `SubagentStop` | `lightsprint cc-event` | Report session activity |
| `PostToolUse` (`Bash`) | `lightsprint cc-pr-created` | Detect a successful `gh pr create` and tell the agent to run the `link-pr` flow |
| `PostToolUse` (`TaskCreate`, `TaskUpdate`) | `lightsprint cc-event` | Sync Claude Code tasks to Lightsprint |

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
├── .github/workflows/          # test.yml (CI) and release.yml
├── hooks/
│   └── hooks.json              # Session lifecycle, PR detection and task sync hooks
├── scripts/
│   ├── lightsprint.js          # Unified CLI entry point (compiled to `lightsprint` binary)
│   ├── ls-cli.js               # CLI commands (exports cliMain)
│   ├── cc-start.js             # SessionStart hook
│   ├── cc-end.js               # SessionEnd hook
│   ├── cc-event.js             # Prompt, stop, subagent and task sync hooks
│   ├── cc-daemon.js            # Per-session daemon (streams events over WebSocket)
│   ├── cc-pr-created.js        # PostToolUse(Bash) PR detection
│   ├── compile.sh              # Build script for the lightsprint binary
│   ├── deploy-tag.sh           # Release tagging (`bun run deploy:tag`)
│   ├── dev-local.sh            # Use a local server + locally built binary
│   ├── dev-restore.sh          # Restore the production config
│   ├── install.ps1             # Windows installer
│   ├── __tests__/              # bun tests
│   └── lib/
│       ├── auth.js             # On-demand OAuth flow (browser → callback → save)
│       ├── browser.js          # Open URLs in the browser
│       ├── cc-utils.js         # Shared hook helpers
│       ├── client.js           # HTTP client with automatic token refresh
│       ├── config.js           # Token resolution + on-demand auth trigger
│       ├── connection.js       # Workspace connection file
│       ├── filelock.js         # File locking for shared state
│       ├── options.js          # Argument parsing
│       ├── output.js           # Text/JSON output
│       ├── schema.js           # Command schemas (`describe`)
│       ├── sentry.js           # Crash reporting
│       ├── status-mapper.js    # Status mapping logic
│       ├── task-map.js         # CC↔LS task ID mapping
│       └── validate.js         # Input validation
├── skills/<name>/SKILL.md      # 17 skills: agent, agent-create-pr, agent-settings, ask,
│                               # claim, comment, create, current-task, delete, get, link-pr,
│                               # merge, projects, review-hub-signals, tasks, unlink-pr, update
├── pi-extension/               # Lightsprint extension for the pi agent
├── docs/                       # Local testing guide, design notes and plans
├── install.sh                  # One-line plugin installer (macOS/Linux)
├── uninstall.sh                # Clean removal
├── npx-install.js              # `npx lightsprint` entry point (runs install.sh)
├── CHANGELOG.md
├── CLAUDE.md                   # Contributor notes and CLI design principles
├── package.json
└── README.md
```

The CLI is compiled with Bun (version in `.bun-version`) into a standalone `lightsprint` binary by `scripts/compile.sh`. Its only npm dependency is `@sentry/node`, which reports CLI crashes. The Sentry DSN is set at build time.

### Local files

| File | Purpose |
|---|---|
| `~/.lightsprint/connection.json` | Active workspace connection — OAuth tokens (access + refresh + expiry) and workspace ID/name |
| `~/.lightsprint/active-task.json` | Currently in-progress task |

---

## Pi extension

`pi-extension/` brings the same Lightsprint features to the [pi](https://github.com/badlogic/pi-mono) coding agent. See [`pi-extension/README.md`](pi-extension/README.md).

---

## Development

```bash
bun install
bun run build    # compile the lightsprint binary (scripts/compile.sh)
bun test
```

- See [`docs/LOCAL_TESTING.md`](docs/LOCAL_TESTING.md) for end-to-end testing against a local server.
- `scripts/dev-local.sh [port]` points the CLI at a local server (`http://localhost:5173` by default) and installs a binary built from your checkout. `scripts/dev-restore.sh` restores the production config. It does not rebuild the binary.
- Release with `bun run deploy:tag`. Record changes in `CHANGELOG.md`.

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
