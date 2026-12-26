# Changelog

## Unreleased

- Remove task comments and dependency options from the Claude Code skills and Pi extension.

- `create` and `update` now use the workspace task routes (`/api/workspaces/{workspaceId}/tasks`). `create` no longer sends `scope` or `workspaceId`. It sends `stackId` only for an explicit `--stack`, and the server picks the default stack otherwise.
- `create --complexity` and `--depends-on` now take effect. The create route does not save them, so the CLI applies the size with a PATCH and adds each dependency through the dependency route. The output shows the saved task and counts only confirmed links.
- When a step after creation fails, `create` exits 1. The output keeps the created task, the confirmed links and a `failures` list, so you can fix the task with `update` and not create it again. `update` also exits 1 when a dependency change fails.
- `update --assignee <name>` resolves one workspace member by exact name, email or user ID and sends `assignee: { userId }`. No match or more than one match is an error. `--unassign` and JSON `"assignee": null` remove the assignee. JSON also takes `{ "userId" | "email" | "slackUserId": "..." }`.
- Task Size now accepts S through XXL: `low`, `medium`, `high`, `critical`, `xxl`.
- `create --json` rejects fields the server would drop, with a list of the allowed fields.
- Removed the `review-hub scores` command and its `review-hub-scores` skill. The Lightsprint server retired the AI readiness overlay route (`/api/review-hub/{prId}/ai-overlay`), so every call returned 404. `lightsprint review-hub scores`, the old `review-hub-scores` spelling and `review-hub scores --help` now fail locally with the `gone` error code and a pointer to `review-hub signals`. They send no request and no error report.

## 0.7.0

- Moved the `ask` command off the retired Ask thread API routes onto the new session endpoints (`/sessions`, `/agent-sessions`). The old routes answer `410 Gone` on an updated Lightsprint server.
- Renamed the command to `session` (`lightsprint session ...`). `lightsprint ask` stays as a deprecated alias.
- `session send <sessionId> <content>` posts a message and returns the turn's dispatch status right away; read the reply with `session get`.
- `session events <sessionId>` fetches the session's stored message history by default (`--last N` for only the last N), matching the old `ask messages` fetch. Pass `--follow` for a live tail instead, bounded by `--timeout-ms` (default 5000ms) or `--last N` events.
- `session messages` is a deprecated alias that dispatches to `send` or `events` depending on whether content is given, matching the old combined command.
- `session create --title <text>` now shows up right away in `create`/`get`/`list` output. It previously printed `"title": null`, since `--title` sets the caller's own name for the session (`name` on the server), not the agent-written title that fills in later.
- A `410` response from the server now tells the user to run `lightsprint upgrade` instead of surfacing a raw status code.
- This version must be installed before the Lightsprint server retires the old Ask thread routes, or the old CLI calls will start failing.

## 0.6.4 and earlier

See the git history for changes before this file existed.
