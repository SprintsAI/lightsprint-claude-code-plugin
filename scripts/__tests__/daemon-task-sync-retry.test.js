import { describe, test, expect, afterEach } from 'bun:test';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'fs';
import { randomBytes } from 'crypto';
import { spawn } from 'child_process';

const CLI_PATH = join(import.meta.dir, '../lightsprint.js');

async function waitFor(predicate, timeoutMs = 5000, intervalMs = 50) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const value = await predicate();
		if (value) return value;
		await new Promise(r => setTimeout(r, intervalMs));
	}
	return null;
}

function isAlive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

describe('daemon task sync retries transient lookup failures', () => {
	let cleanup = [];

	afterEach(async () => {
		for (const fn of cleanup.reverse()) {
			try { await fn(); } catch {}
		}
		cleanup = [];
	});

	test('a later TaskCreate event still syncs after one failed session-task lookup', async () => {
		const configDir = join(tmpdir(), `lightsprint-daemon-retry-${randomBytes(8).toString('hex')}`);
		const sessionsDir = join(configDir, 'cc-sessions');
		mkdirSync(sessionsDir, { recursive: true, mode: 0o700 });

		const ccSessionId = 'cc-session-retry';
		const lsSessionId = 'ls-sess-retry';
		const credsPath = join(sessionsDir, '.creds-retry.json');
		writeFileSync(credsPath, JSON.stringify({
			accessToken: 'mock-access-token',
			refreshToken: 'mock-refresh-token',
			expiresAt: String(Date.now() + 3600000),
		}), { mode: 0o600 });

		let taskLookups = 0;
		const createdTasks = [];
		const dependencies = [];
		const wsMessages = [];

		const server = Bun.serve({
			port: 0,
			async fetch(req, srv) {
				const url = new URL(req.url);

				if (url.pathname === '/cc-ws') {
					const upgraded = srv.upgrade(req);
					if (upgraded) return undefined;
					return new Response('upgrade failed', { status: 400 });
				}

				if (url.pathname === '/oauth/token') {
					return Response.json({
						access_token: 'mock-access-token',
						refresh_token: 'mock-refresh-token',
						expires_in: 3600,
					});
				}

				if (url.pathname === `/api/cc-sessions/${lsSessionId}/task` && req.method === 'GET') {
					taskLookups++;
					if (taskLookups === 1) {
						return Response.json({ error: 'transient_failure' }, { status: 400 });
					}
					return Response.json({ task: { id: 'parent-task-1', title: 'Parent task' } });
				}

				if (url.pathname === '/api/tasks' && req.method === 'POST') {
					const body = await req.json().catch(() => ({}));
					createdTasks.push(body);
					return Response.json({
						task: {
							id: 'child-task-1',
							title: body.title || '',
							status: body.status || 'backlog',
							workspaceId: body.workspaceId || 'mock-workspace-id',
						},
					}, { status: 201 });
				}

				if (url.pathname === '/api/tasks/parent-task-1/dependencies' && req.method === 'POST') {
					const body = await req.json().catch(() => ({}));
					dependencies.push(body);
					return Response.json({ ok: true });
				}

				return Response.json({ error: 'not_found', path: url.pathname }, { status: 404 });
			},
			websocket: {
				message(ws, message) {
					const msg = JSON.parse(message);
					wsMessages.push(msg);
					if (msg.type === 'session:start') {
						ws.send(JSON.stringify({ type: 'ack', id: msg.id, ok: true, sessionId: lsSessionId }));
					}
					if (msg.type === 'session:end') {
						ws.send(JSON.stringify({ type: 'ack', id: msg.id, ok: true }));
					}
				},
			},
		});

		const dummyProc = Bun.spawn(['sleep', '300'], { stdout: 'ignore', stderr: 'ignore' });

		const daemonProc = spawn(process.execPath, [CLI_PATH, 'cc-daemon'], {
			detached: true,
			stdio: 'ignore',
			env: {
				...process.env,
				LIGHTSPRINT_CONFIG_DIR: configDir,
				LS_CREDS_FILE: credsPath,
				LS_BASE_URL: `http://127.0.0.1:${server.port}`,
				LS_WORKSPACE_ID: 'mock-workspace-id',
				LS_SESSION_ID: ccSessionId,
				LS_CWD: process.cwd(),
				LS_CC_PID: String(dummyProc.pid),
				LS_GIT_BRANCH: 'main',
			},
		});
		daemonProc.unref();

		cleanup.push(async () => {
			if (isAlive(daemonProc.pid)) {
				try { process.kill(daemonProc.pid, 'SIGTERM'); } catch {}
				const exited = await waitFor(() => !isAlive(daemonProc.pid), 2000, 50);
				if (!exited && isAlive(daemonProc.pid)) {
					try { process.kill(daemonProc.pid, 'SIGKILL'); } catch {}
				}
			}
			try { dummyProc.kill(); } catch {}
			await dummyProc.exited;
			server.stop();
			try { rmSync(configDir, { recursive: true, force: true }); } catch {}
		});

		const stateFile = join(sessionsDir, `${ccSessionId}.json`);
		const state = await waitFor(() => {
			try {
				const parsed = JSON.parse(readFileSync(stateFile, 'utf-8'));
				return parsed?.port && parsed?.daemonToken && parsed?.lsSessionId === lsSessionId ? parsed : null;
			} catch {
				return null;
			}
		}, 6000);
		expect(state).not.toBeNull();

		const postEvent = (ccTaskId, subject) => fetch(`http://127.0.0.1:${state.port}/event`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${state.daemonToken}`,
			},
			body: JSON.stringify({
				eventType: 'PostToolUse',
				payload: {
					hook_event_name: 'PostToolUse',
					tool_name: 'TaskCreate',
					tool_input: { subject, description: `${subject} description` },
					tool_response: { task: { id: ccTaskId } },
				},
			}),
			signal: AbortSignal.timeout(3000),
		});

		// First event hits the transient 400 from the session-task lookup.
		const firstResponse = await postEvent('cc-task-1', 'Dropped subtask');
		expect(firstResponse.status).toBe(200);
		expect(await waitFor(() => taskLookups >= 1, 3000)).toBe(true);

		// Wait until the daemon's catch block has finished handling the failure.
		const logFile = join(configDir, 'daemon.log');
		await waitFor(() => {
			try {
				return readFileSync(logFile, 'utf-8').includes('Failed to fetch session task');
			} catch {
				return false;
			}
		}, 3000);
		await new Promise(r => setTimeout(r, 100));

		expect(createdTasks).toHaveLength(0);

		// Second event must retry the lookup and create the subtask + dependency.
		const secondResponse = await postEvent('cc-task-2', 'Follow-up task');
		expect(secondResponse.status).toBe(200);
		expect(await waitFor(() => createdTasks.length > 0, 4000)).toBe(true);
		expect(await waitFor(() => dependencies.length > 0, 4000)).toBe(true);

		expect(taskLookups).toBeGreaterThanOrEqual(2);
		expect(createdTasks[0]).toMatchObject({
			workspaceId: 'mock-workspace-id',
			title: 'Follow-up task',
			description: 'Follow-up task description',
			status: 'backlog',
			ccSessionId: lsSessionId,
		});
		expect(dependencies[0]).toEqual({ dependsOnTaskId: 'child-task-1' });
		expect(wsMessages.some(m => m.type === 'session:start')).toBe(true);
	}, 20000);
});
