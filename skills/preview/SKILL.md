---
name: preview
description: Use when the user says 'preview my change', 'run this on Lightsprint', 'deploy/spin up a preview', or wants a live preview link for the current branch. Starts or checks a live Lightsprint preview of the pushed branch and returns its URL.
---

Get a live Lightsprint preview URL for the current git branch. The preview runs the app from the **pushed** branch on Lightsprint. It updates on every push, pauses after 10 minutes without traffic, and wakes when someone opens the URL.

```bash
lightsprint preview $ARGUMENTS
```

Usage: `preview [--branch <b>] [--repo <owner/name>] [--stack <id>] [--status] [--output json]`

- `--branch`: the branch to preview. Default: the current branch (`git rev-parse --abbrev-ref HEAD`).
- `--repo`: `owner/name` or a git remote URL. Default: the `origin` remote.
- `--stack`: the stack id, only when the repo belongs to several stacks (the error lists them).
- `--status`: read the preview without starting or waking it.

## Flow

1. Find the branch and repo: `git rev-parse --abbrev-ref HEAD` and `git remote get-url origin`.
2. Check that the change is pushed: `git status --porcelain` and `git rev-list @{u}..HEAD`.
   - The preview builds from the pushed branch only. It never uploads local files.
   - If anything is uncommitted or unpushed, tell the user and **ask before you commit or push**. Never push without consent.
   - If the user is on the default branch with local changes, offer to create a branch, commit and push first.
   - If the branch has no upstream yet, offer `git push -u origin <branch>`.
3. Run `lightsprint preview --output json`.
4. Report the result:
   - `state: "running"`: share `url` (and `serviceUrls` when there are several).
   - `state: "starting"`: say the preview starts in a few minutes, and share `taskUrl`.
   - Always relay `hint`.
5. While `state` is `starting`, offer to check again with `lightsprint preview --status --output json`.

## Errors

- `stack_required`: the repo belongs to several stacks. Ask the user which one from `candidates`, then pass `--stack <id>`.
- `branch_not_found`: the branch is not on the remote. Push it first (with consent), then run again.
- `preview_unavailable`: the task sandbox failed. Share `taskUrl` so the user can open the task.
- HTTP 403 on start: the connection lacks agent access. Tell the user to run `lightsprint connect` again.
