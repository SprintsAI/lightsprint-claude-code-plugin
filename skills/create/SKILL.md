---
name: create
description: Create a new task in the workspace default stack. Use to add work items directly from Claude Code.
---

Run this command to create a new Lightsprint task in the workspace default stack:

```bash
lightsprint create --cc-pid $PPID --title "$ARGUMENTS"
```

Usage: `create <title> [options]` or `create --title <text> [options]`

Both positional and flag syntax work: `lightsprint create "Fix login bug"` is the same as `lightsprint create --title "Fix login bug"`.

Aliases: `create-task`, `new`, `add` all resolve to `create`.

## Flags

| Flag | Required | Description |
|------|----------|-------------|
| `--title <text>` | Yes | Task title. Max 500 chars. |
| `--description <text>` | No | Task description. Supports multiline text. Max 50000 chars. |
| `--complexity <level>` | No | Task Size: `low` (S), `medium` (M), `high` (L), `critical` (XL), or `xxl` (XXL). The CLI applies it right after creation. |
| `--status <status>` | No | Initial status: `backlog` (default), `todo`, `in_progress`, `in_review`, or `done`. |
| `--project <projectId>` | No | Assign to a project by ID. Use `lightsprint projects` to find project IDs. |
| `--stack <ref>` | No | Create the task in a specific stack. Accepts a stack ID, task prefix, or name. Use `lightsprint stacks` to list stacks. Defaults to the workspace default stack. |
| `--json-body <json>` | No | Raw JSON body. Fields: `title`, `description`, `status`, `projectId`, `stackId` (ID, prefix or name), `complexity`, plus other create fields. `scope` and `workspaceId` are rejected. Cannot combine with `--title`, `--description`, `--complexity` or `--status`. |
| `--dry-run` | No | Validate inputs without calling the API. |
| `--output json` | No | Return structured JSON instead of human-readable text. |

## Partial failure (IMPORTANT)

The server creates the task first. Then the CLI sets the Task Size.
If that step fails, the command exits `1`. The output keeps `created: true`, the `task`, and a `failures` list.
**Do not create the task again.** Fix the failed step with `lightsprint update <taskId>` (for example `--complexity`).

## Output

Returns the created task's title, ID, status, complexity, and description. Also prints the `metadata` snippet needed to link this task to a Claude Code task.

After creating, the task ID is returned. You can link it to a Claude Code task with:
- Use TaskCreate with `metadata: { lightsprint_task_id: "<the LS task ID>" }`
- This links the CC task to the LS task so future updates sync automatically
