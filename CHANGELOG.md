# Changelog

## Unreleased

- Added `lightsprint preview [--branch] [--repo] [--stack] [--status]`. It calls the branch preview API (`/api/workspaces/{workspaceId}/previews`) and prints the preview URL, state, task link and hint. It defaults to the current branch and the `origin` remote.
- Added the `preview` skill. It triggers on "preview my change", "run this on Lightsprint" and "deploy/spin up a preview". It checks that the change is pushed and asks before it commits or pushes.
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
