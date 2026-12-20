/**
 * Cross-repository request contract for `lightsprint create` and `lightsprint update`.
 *
 * contracts/cli-task-contract.json lists CLI invocations, the exact workspace task
 * requests they must send (method, path, body, response status) and the state the
 * server must save. This test runs the real CLI against a strict in-memory server that
 * follows the workspace API rules:
 *   - POST /api/workspaces/{ws}/tasks rejects `scope` and `workspaceId`, and saves only
 *     the fields the create schema keeps (no complexity, no dependency IDs).
 *   - PATCH .../tasks/{ref} takes `assignee` as { userId | email | slackUserId } or null.
 *   - POST/DELETE .../tasks/{ref}/dependencies take { dependsOnTaskId } and 404 on unknown tasks.
 *
 * The lightsprint repository replays the same file through the real route handlers
 * (app/src/routes/api/workspaces/[workspaceId]/tasks/cli-task-contract.test.ts), so a
 * permissive mock here cannot hide a mismatch.
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { tmpdir } from 'os';
import { existsSync, readFileSync, rmSync } from 'fs';
import { randomBytes } from 'crypto';

const CLI_PATH = join(import.meta.dir, '../lightsprint.js');
const FIXTURE_PATH = join(import.meta.dir, 'contracts/cli-task-contract.json');
const fixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf-8'));
const WS = fixture.workspaceId;
const TASKS_PATH = `/api/workspaces/${WS}/tasks`;
const CONFIG_DIR = join(tmpdir(), `lightsprint-contract-${randomBytes(8).toString('hex')}`);

const CREATE_FIELDS = ['title', 'description', 'status', 'projectId', 'priority', 'assignedUserId', 'baseBranch', 'suggestion', 'prompt', 'attachedImages', 'attachedFiles', 'idempotencyKey'];
const SIZES = ['low', 'medium', 'high', 'critical', 'xxl'];
const STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'done'];

function createStore() {
	const tasks = new Map(fixture.seed.tasks.map(t => [t.id, { ...t, dependsOn: [] }]));
	for (const d of fixture.seed.dependencies) tasks.get(d.taskId).dependsOn.push(d.dependsOnTaskId);
	return { tasks, created: 0 };
}

function findTask(store, ref) {
	if (store.tasks.has(ref)) return store.tasks.get(ref);
	const m = /^([A-Za-z][A-Za-z0-9]*)-(\d{1,6})$/.exec(ref);
	if (!m) return null;
	const stack = fixture.seed.stacks.find(s => s.taskPrefix.toLowerCase() === m[1].toLowerCase());
	if (!stack) return null;
	return [...store.tasks.values()].find(t => t.stackId === stack.id && t.taskNumber === Number(m[2])) || null;
}

function view(store, task) {
	const stack = fixture.seed.stacks.find(s => s.id === task.stackId);
	const member = fixture.seed.members.find(m => m.userId === task.assignedUserId);
	return {
		...task,
		workspaceId: WS,
		ref: stack ? `${stack.taskPrefix}-${task.taskNumber}` : null,
		assignedUser: member ? { id: member.userId, name: member.name, email: member.email } : null,
	};
}

const err = (status, message) => Response.json({ error: message }, { status });

function startServer() {
	const state = { store: createStore(), log: [] };
	const server = Bun.serve({
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			const path = url.pathname;
			const method = req.method;
			const text = method === 'GET' ? '' : await req.text();
			const body = text ? JSON.parse(text) : undefined;
			const respond = (response) => {
				if (path.startsWith(TASKS_PATH) && path !== `${TASKS_PATH}/resolve`) {
					state.log.push({ method, path, status: response.status, ...(body !== undefined ? { body } : {}) });
				}
				return response;
			};
			return respond(handle(state.store, method, path, url, body));
		},
	});
	return { server, state };
}

function handle(store, method, path, url, body) {
	if (path === '/oauth/token') return Response.json({ access_token: 't', refresh_token: 'r', expires_in: 3600 });
	if (path === `/api/workspaces/${WS}/stacks` && method === 'GET') return Response.json({ stacks: fixture.seed.stacks });
	if (path === `/api/workspaces/${WS}/members` && method === 'GET') {
		const data = fixture.seed.members.map(m => ({ userId: m.userId, role: 'member', user: { id: m.userId, name: m.name, email: m.email } }));
		return Response.json({ data, totalCount: data.length, hasMore: false });
	}
	if (path === `${TASKS_PATH}/resolve` && method === 'GET') {
		const task = findTask(store, url.searchParams.get('ref'));
		return task ? Response.json({ taskId: task.id }) : err(404, 'Task not found');
	}

	if (path === TASKS_PATH && method === 'POST') {
		if (!body || typeof body !== 'object') return err(400, 'Body must be a JSON object');
		if ('workspaceId' in body) return err(400, 'workspaceId comes from the path; do not pass it in the body');
		if ('scope' in body) return err(400, 'Pass stackId to choose a stack; scope is not accepted');
		const stack = body.stackId === undefined
			? fixture.seed.stacks.find(s => s.isDefault)
			: fixture.seed.stacks.find(s => s.id === body.stackId);
		if (!stack) return err(404, 'Stack not found');
		if (typeof body.title !== 'string' || !body.title) return err(400, 'title is required');
		if (body.status !== undefined && !STATUSES.includes(body.status)) return err(400, 'Invalid status');
		// Like the real create schema: unknown fields (complexity, dependencyTaskIds, ...) are not saved.
		const kept = Object.fromEntries(CREATE_FIELDS.filter(k => body[k] !== undefined).map(k => [k, body[k]]));
		store.created += 1;
		const id = fixture.newTaskIds[store.created - 1] || `new-task-${store.created}`;
		const taskNumber = Math.max(0, ...[...store.tasks.values()].filter(t => t.stackId === stack.id).map(t => t.taskNumber)) + 1;
		const projectId = kept.projectId && fixture.seed.projects.includes(kept.projectId) ? kept.projectId : null;
		const task = { id, stackId: stack.id, taskNumber, title: kept.title, description: kept.description ?? null, status: kept.status ?? 'backlog', complexity: null, assignedUserId: null, projectId, dependsOn: [] };
		store.tasks.set(id, task);
		return Response.json({ task: view(store, task), taskPrefix: stack.taskPrefix, ...(kept.projectId && !projectId ? { projectDropped: true } : {}) }, { status: 201 });
	}

	const m = path.match(new RegExp(`^${TASKS_PATH}/([^/]+)(/dependencies)?$`));
	if (!m) return err(404, `No route for ${method} ${path}`);
	const task = findTask(store, m[1]);
	if (!task) return err(404, 'Task not found');

	if (m[2]) {
		if (method !== 'POST' && method !== 'DELETE') return err(405, 'Method not allowed');
		if (!body || typeof body.dependsOnTaskId !== 'string' || !body.dependsOnTaskId) return err(400, 'dependsOnTaskId is required');
		if (!store.tasks.has(body.dependsOnTaskId)) return err(404, 'Task not found');
		if (method === 'POST') {
			if (body.dependsOnTaskId === task.id) return err(400, 'A task cannot depend on itself');
			if (!task.dependsOn.includes(body.dependsOnTaskId)) task.dependsOn.push(body.dependsOnTaskId);
			return Response.json({ ok: true }, { status: 201 });
		}
		task.dependsOn = task.dependsOn.filter(id => id !== body.dependsOnTaskId);
		return new Response(null, { status: 204 });
	}

	if (method === 'GET') return Response.json({ task: view(store, task) });
	if (method !== 'PATCH') return err(405, 'Method not allowed');
	if (!body || typeof body !== 'object') return err(400, 'Body must be a JSON object');
	if ('workspaceId' in body) return err(400, 'workspaceId comes from the path; do not pass it in the body');
	const { assignee, ...fields } = body;
	if (assignee !== undefined) {
		if (assignee === null) {
			task.assignedUserId = null;
		} else {
			const keys = ['userId', 'email', 'slackUserId'].filter(k => assignee && typeof assignee === 'object' && assignee[k] !== undefined);
			if (keys.length !== 1) return err(400, 'assignee must name exactly one of userId, email or slackUserId');
			const member = fixture.seed.members.find(mm => (keys[0] === 'userId' ? mm.userId : mm.email) === assignee[keys[0]]);
			if (!member) return err(404, 'Assignee is not a workspace member');
			task.assignedUserId = member.userId;
		}
	}
	if (fields.complexity !== undefined) {
		if (fields.complexity !== null && !SIZES.includes(fields.complexity)) return err(400, 'Validation failed');
		task.complexity = fields.complexity;
	}
	if (fields.status !== undefined) task.status = fields.status;
	if (fields.title !== undefined) task.title = fields.title;
	if (fields.projectId !== undefined) task.projectId = fields.projectId;
	return Response.json({ task: view(store, task) });
}

async function runCli(baseUrl, argv) {
	const proc = Bun.spawn(['bun', 'run', CLI_PATH, ...argv, '--output', 'json'], {
		stdout: 'pipe',
		stderr: 'pipe',
		env: { ...process.env, LIGHTSPRINT_CONFIG_DIR: CONFIG_DIR, LIGHTSPRINT_BASE_URL: baseUrl },
	});
	const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
	const exitCode = await proc.exited;
	let json = null;
	try { json = JSON.parse(stdout); } catch {}
	return { stdout, stderr, exitCode, json };
}

function savedState(store, taskId) {
	const t = store.tasks.get(taskId);
	return t && { stackId: t.stackId, status: t.status, projectId: t.projectId, complexity: t.complexity, assignedUserId: t.assignedUserId, dependsOn: [...t.dependsOn].sort() };
}

describe('CLI task request contract', () => {
	let mock;
	const originalConfigDir = process.env.LIGHTSPRINT_CONFIG_DIR;

	beforeAll(async () => {
		process.env.LIGHTSPRINT_CONFIG_DIR = CONFIG_DIR;
		const { writeConnection } = await import('../lib/connection.js');
		mock = startServer();
		writeConnection({
			workspaceId: WS,
			workspaceName: 'Contract Workspace',
			accessToken: 'contract-access-token',
			refreshToken: 'contract-refresh-token',
			expiresAt: Date.now() + 3600000,
			baseUrl: `http://localhost:${mock.server.port}`,
		});
	});

	afterAll(() => {
		mock?.server.stop();
		rmSync(CONFIG_DIR, { recursive: true, force: true });
		if (originalConfigDir === undefined) delete process.env.LIGHTSPRINT_CONFIG_DIR;
		else process.env.LIGHTSPRINT_CONFIG_DIR = originalConfigDir;
	});

	test('the fixture covers every Task Size, both stack modes, dependencies, partial failure and assignment', () => {
		const text = JSON.stringify(fixture.scenarios);
		for (const size of SIZES) expect(text).toContain(`"complexity":"${size}"`);
		const creates = fixture.scenarios.flatMap(s => s.requests).filter(r => r.method === 'POST' && r.path === TASKS_PATH);
		expect(creates.some(r => r.body.stackId)).toBe(true);
		expect(creates.some(r => !('stackId' in r.body))).toBe(true);
		expect(fixture.scenarios.some(s => s.exitCode === 1 && s.output?.partial)).toBe(true);
		expect(text).toContain('"assignee":null');
	});

	for (const scenario of fixture.scenarios) {
		test(scenario.name, async () => {
			mock.state.store = createStore();
			mock.state.log.length = 0;
			const result = await runCli(`http://localhost:${mock.server.port}`, scenario.argv);
			if (result.exitCode !== scenario.exitCode) console.error(scenario.name, result.stderr, result.stdout);

			expect(result.exitCode).toBe(scenario.exitCode);
			expect(mock.state.log).toEqual(scenario.requests);
			if (scenario.output) expect(result.json).toMatchObject(scenario.output);
			if (scenario.stderrIncludes) expect(result.stderr).toContain(scenario.stderrIncludes);
			for (const [taskId, expected] of Object.entries(scenario.state)) {
				expect(savedState(mock.state.store, taskId)).toMatchObject(expected);
			}
		}, 30000);
	}

	// In a stack checkout both repositories sit side by side. Catch drift between the two copies there.
	const sibling = join(import.meta.dir, '../../../lightsprint/app/src/routes/api/workspaces/[workspaceId]/tasks/cli-task-contract.json');
	test.skipIf(!existsSync(sibling))('the lightsprint copy of the fixture is identical', () => {
		expect(readFileSync(sibling, 'utf-8')).toBe(readFileSync(FIXTURE_PATH, 'utf-8'));
	});
});
