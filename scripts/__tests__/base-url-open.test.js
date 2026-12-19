import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdirSync, rmSync, writeFileSync, chmodSync, existsSync, readFileSync, unlinkSync } from 'fs';
import { randomBytes } from 'crypto';
import { openUrlSync } from '../lib/browser.js';

const CLI_PATH = join(import.meta.dir, '../lightsprint.js');
const TEST_CONFIG_DIR = join(tmpdir(), `lightsprint-base-url-${randomBytes(8).toString('hex')}`);
const CONNECTION_FILE = join(TEST_CONFIG_DIR, 'connection.json');
const FAKE_BIN_DIR = join(TEST_CONFIG_DIR, 'bin');
const ARGS_FILE = join(TEST_CONFIG_DIR, 'opener-args.txt');
const MARKER_FILE = join(TEST_CONFIG_DIR, 'pwned');
const FAKE_OPENER = process.platform === 'darwin' ? 'open' : 'xdg-open';

function writeTestConnection({ workspaceId = 'ws1', baseUrl = 'https://app.lightsprint.ai' } = {}) {
	mkdirSync(TEST_CONFIG_DIR, { recursive: true, mode: 0o700 });
	writeFileSync(CONNECTION_FILE, JSON.stringify({
		workspaceId,
		workspaceName: 'Mock Workspace',
		accessToken: 'mock-access-token',
		refreshToken: 'mock-refresh-token',
		expiresAt: Date.now() + 3600000,
		baseUrl,
	}, null, 2), { mode: 0o600 });
}

beforeAll(() => {
	mkdirSync(FAKE_BIN_DIR, { recursive: true, mode: 0o700 });
	const openerPath = join(FAKE_BIN_DIR, FAKE_OPENER);
	writeFileSync(openerPath, `#!/bin/sh\nprintf '%s' "$1" > "$LIGHTSPRINT_FAKE_OPEN_ARGS"\n`);
	chmodSync(openerPath, 0o755);
});

afterAll(() => {
	try { rmSync(TEST_CONFIG_DIR, { recursive: true, force: true }); } catch {}
});

beforeEach(() => {
	try { unlinkSync(ARGS_FILE); } catch {}
	try { unlinkSync(MARKER_FILE); } catch {}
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

describe('base URL validation', () => {
	test('non-HTTPS env override falls back to the default instead of leaking tokens over HTTP', async () => {
		const result = await runCli(['status', '--output', 'json'], {
			LIGHTSPRINT_BASE_URL: 'http://evil.example',
		});
		expect(result.exitCode).toBe(0);
		const status = JSON.parse(result.stdout);
		expect(status.baseUrl).toBe('https://app.lightsprint.ai');
	});

	test('non-HTTP scheme env override falls back to the default', async () => {
		const result = await runCli(['status', '--output', 'json'], {
			LIGHTSPRINT_BASE_URL: 'ftp://example.com',
		});
		expect(result.exitCode).toBe(0);
		expect(JSON.parse(result.stdout).baseUrl).toBe('https://app.lightsprint.ai');
	});

	test('invalid baseUrl in connection.json falls back to the default', async () => {
		writeTestConnection({ baseUrl: 'http://evil.example' });
		const result = await runCli(['status', '--output', 'json']);
		expect(result.exitCode).toBe(0);
		expect(JSON.parse(result.stdout).baseUrl).toBe('https://app.lightsprint.ai');
	});

	test('valid HTTPS env override is preserved', async () => {
		const result = await runCli(['status', '--output', 'json'], {
			LIGHTSPRINT_BASE_URL: 'https://staging.lightsprint.ai',
		});
		expect(result.exitCode).toBe(0);
		expect(JSON.parse(result.stdout).baseUrl).toBe('https://staging.lightsprint.ai');
	});

	test('localhost HTTP env override is still allowed for development', async () => {
		const result = await runCli(['status', '--output', 'json'], {
			LIGHTSPRINT_BASE_URL: 'http://localhost:5173',
		});
		expect(result.exitCode).toBe(0);
		expect(JSON.parse(result.stdout).baseUrl).toBe('http://localhost:5173');
	});
});

describe('lightsprint open browser launch', () => {
	test('passes the URL as a single argument without shell command expansion', async () => {
		if (process.platform === 'win32') return;
		const injectedBaseUrl = `https://example.com/$(touch ${MARKER_FILE})`;
		writeTestConnection({ baseUrl: injectedBaseUrl });

		const result = await runCli(['open', '--output', 'json'], {
			PATH: `${FAKE_BIN_DIR}:${process.env.PATH}`,
			LIGHTSPRINT_FAKE_OPEN_ARGS: ARGS_FILE,
		});

		expect(result.exitCode).toBe(0);
		expect(existsSync(MARKER_FILE)).toBe(false);
		expect(existsSync(ARGS_FILE)).toBe(true);
		const openedUrl = readFileSync(ARGS_FILE, 'utf-8');
		expect(openedUrl).toBe(`${injectedBaseUrl}/workspaces/ws1/tasks`);
		const output = JSON.parse(result.stdout);
		expect(output.opened).toBe(true);
		expect(output.url).toBe(`${injectedBaseUrl}/workspaces/ws1/tasks`);
	});

	test('rejects an invalid workspace ID before launching the opener', async () => {
		writeTestConnection({ workspaceId: 'ws?x=1' });
		const result = await runCli(['open', '--output', 'json'], {
			PATH: `${FAKE_BIN_DIR}:${process.env.PATH}`,
			LIGHTSPRINT_FAKE_OPEN_ARGS: ARGS_FILE,
		});
		expect(result.exitCode).toBe(1);
		const err = JSON.parse(result.stderr.trim());
		expect(err.error).toBe('validation_error');
		expect(err.message).toMatch(/Invalid Workspace ID/);
		expect(existsSync(ARGS_FILE)).toBe(false);
	});

	test('openUrlSync rejects non-HTTP(S) URLs without spawning an opener', () => {
		expect(openUrlSync('javascript:alert(1)', { platform: 'darwin' })).toBe(false);
		expect(openUrlSync('file:///etc/passwd', { platform: 'linux' })).toBe(false);
		expect(openUrlSync('not a url', { platform: 'linux' })).toBe(false);
	});
});
