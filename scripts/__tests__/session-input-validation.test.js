import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { randomBytes } from 'crypto';

const CLI_PATH = join(import.meta.dir, '../lightsprint.js');
const TEST_CONFIG_DIR = join(tmpdir(), `lightsprint-session-validation-${randomBytes(8).toString('hex')}`);
const CONNECTION_FILE = join(TEST_CONFIG_DIR, 'connection.json');

let server;
let requests = [];

function writeTestConnection({ workspaceId = 'ws1', baseUrl } = {}) {
	mkdirSync(TEST_CONFIG_DIR, { recursive: true, mode: 0o700 });
	writeFileSync(CONNECTION_FILE, JSON.stringify({
		workspaceId,
		workspaceName: 'Mock Workspace',
		accessToken: 'mock-access-token',
		refreshToken: 'mock-refresh-token',
		expiresAt: Date.now() + 3600000,
		baseUrl: baseUrl || `http://127.0.0.1:${server.port}`,
	}, null, 2), { mode: 0o600 });
}

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			requests.push({ method: req.method, pathname: url.pathname, search: url.search });
			await req.text().catch(() => '');
			if (req.method === 'DELETE') {
				return Response.json({ deleted: true });
			}
			return Response.json({ ok: true });
		},
	});
	writeTestConnection();
});

afterAll(() => {
	server.stop();
	try { rmSync(TEST_CONFIG_DIR, { recursive: true, force: true }); } catch {}
});

beforeEach(() => {
	requests = [];
	writeTestConnection();
});

async function runCli(args, env = {}) {
	const proc = Bun.spawn(['bun', 'run', CLI_PATH, ...args], {
		stdout: 'pipe',
		stderr: 'pipe',
		env: {
			...process.env,
			LIGHTSPRINT_CONFIG_DIR: TEST_CONFIG_DIR,
			LIGHTSPRINT_BASE_URL: '',
			...env,
		},
	});
	const [stdout, stderr] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
	]);
	const exitCode = await proc.exited;
	return { stdout, stderr, exitCode };
}

function expectValidationError(result, messagePattern) {
	expect(result.exitCode).toBe(1);
	expect(requests).toHaveLength(0);
	const err = JSON.parse(result.stderr.trim());
	expect(err.error).toBe('validation_error');
	expect(err.message).toMatch(messagePattern);
}

describe('session command input validation', () => {
	test.each([
		['session get with query in ID', ['session', 'get', 'sess1?x=1']],
		['session get with path traversal', ['session', 'get', 'sess1/../../tasks']],
		['session send with query in ID', ['session', 'send', 'sess1?x=1', 'hello']],
		['session events with fragment in ID', ['session', 'events', 'sess1#frag']],
		['session events --follow with traversal in ID', ['session', 'events', 'sess1/..', '--follow']],
		['session cancel with percent encoding in ID', ['session', 'cancel', 'sess1%2f']],
		['session delete with dot traversal in ID', ['session', 'delete', 'sess1..']],
	])('rejects invalid session ID locally: %s', async (_name, args) => {
		const result = await runCli([...args, '--output', 'json']);
		expectValidationError(result, /Invalid Session ID/);
	});

	test.each([
		['session events --last negative', ['session', 'events', 'sess1', '--last', '-1'], /last must be a non-negative integer/],
		['session events --last non-numeric', ['session', 'events', 'sess1', '--last', '10abc'], /last must be a non-negative integer/],
		['session events --timeout-ms non-numeric', ['session', 'events', 'sess1', '--follow', '--timeout-ms', 'soon'], /timeout-ms must be a non-negative integer/],
		['session list --limit negative', ['session', 'list', '--limit', '-5'], /limit must be a non-negative integer/],
		['session list --limit partial number', ['session', 'list', '--limit', '10abc'], /limit must be a non-negative integer/],
		['session list --offset non-numeric', ['session', 'list', '--offset', 'nope'], /offset must be a non-negative integer/],
	])('rejects invalid numeric flag locally: %s', async (_name, args, pattern) => {
		const result = await runCli([...args, '--output', 'json']);
		expectValidationError(result, pattern);
	});

	test('rejects an invalid workspace ID from connection.json before making a request', async () => {
		writeTestConnection({ workspaceId: 'ws?x=1' });
		const result = await runCli(['session', 'get', 'sess1', '--output', 'json']);
		expect(result.exitCode).toBe(1);
		expect(requests).toHaveLength(0);
		const err = JSON.parse(result.stderr.trim());
		expect(err.error).toBe('validation_error');
		expect(err.message).toMatch(/Invalid Workspace ID/);
	});

	test('still allows valid session IDs and numeric flags', async () => {
		const result = await runCli(['session', 'delete', 'valid-sess', '--output', 'json']);
		expect(result.exitCode).toBe(0);
		expect(requests).toHaveLength(1);
		expect(requests[0]).toMatchObject({
			method: 'DELETE',
			pathname: '/api/workspaces/ws1/sessions/valid-sess',
		});
	});
});
