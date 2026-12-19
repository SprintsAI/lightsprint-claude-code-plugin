import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, rmSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { apiRequest, setConfig } from '../lib/client.js';
import { readConnection, writeConnection } from '../lib/connection.js';
import { withFileLock } from '../lib/filelock.js';
import { refreshTokensWithLock } from '../lib/token-refresh.js';

let tempDir;
let originalConfigDir;

beforeEach(() => {
	originalConfigDir = process.env.LIGHTSPRINT_CONFIG_DIR;
	tempDir = mkdtempSync(join(tmpdir(), 'ls-token-refresh-'));
	process.env.LIGHTSPRINT_CONFIG_DIR = tempDir;
});

afterEach(() => {
	if (originalConfigDir === undefined) {
		delete process.env.LIGHTSPRINT_CONFIG_DIR;
	} else {
		process.env.LIGHTSPRINT_CONFIG_DIR = originalConfigDir;
	}
	try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
});

describe('token refresh coordination', () => {
	test('concurrent apiRequest calls share one refresh when refresh tokens rotate', async () => {
		let refreshCalls = 0;
		let refreshUsed = false;
		const authHeaders = [];

		const server = Bun.serve({
			port: 0,
			async fetch(req) {
				const url = new URL(req.url);
				if (url.pathname === '/oauth/token') {
					refreshCalls++;
					const params = new URLSearchParams(await req.text());
					const token = params.get('refresh_token');
					if (token !== 'R1' || refreshUsed) {
						return Response.json({ error: 'invalid_grant' }, { status: 400 });
					}
					refreshUsed = true;
					await new Promise(r => setTimeout(r, 100));
					return Response.json({
						access_token: 'A2',
						refresh_token: 'R2',
						expires_in: 3600,
					});
				}
				authHeaders.push(req.headers.get('authorization'));
				return Response.json({ ok: true, path: url.pathname });
			},
		});

		try {
			setConfig({
				workspaceId: 'ws1',
				baseUrl: `http://127.0.0.1:${server.port}`,
				accessToken: 'A1',
				refreshToken: 'R1',
				expiresAt: Date.now() - 1000,
			});

			const [first, second] = await Promise.all([
				apiRequest('/api/one'),
				apiRequest('/api/two'),
			]);

			expect(first).toEqual({ ok: true, path: '/api/one' });
			expect(second).toEqual({ ok: true, path: '/api/two' });
			expect(refreshCalls).toBe(1);
			expect(authHeaders).toEqual(['Bearer A2', 'Bearer A2']);
		} finally {
			server.stop();
		}
	});

	test('adopts tokens persisted by another process while waiting for the lock', async () => {
		let refreshCalls = 0;
		const authHeaders = [];

		const server = Bun.serve({
			port: 0,
			async fetch(req) {
				const url = new URL(req.url);
				if (url.pathname === '/oauth/token') {
					refreshCalls++;
					return Response.json({ error: 'invalid_grant' }, { status: 400 });
				}
				authHeaders.push(req.headers.get('authorization'));
				return Response.json({ ok: true });
			},
		});

		try {
			const baseUrl = `http://127.0.0.1:${server.port}`;
			mkdirSync(tempDir, { recursive: true, mode: 0o700 });
			writeConnection({
				workspaceId: 'ws1',
				workspaceName: 'Test Workspace',
				accessToken: 'A1',
				refreshToken: 'R1',
				expiresAt: Date.now() - 1000,
				baseUrl,
			});
			setConfig({
				workspaceId: 'ws1',
				baseUrl,
				accessToken: 'A1',
				refreshToken: 'R1',
				expiresAt: Date.now() - 1000,
			});

			const lockPath = join(tempDir, 'connection.json.lock');
			const holder = withFileLock(lockPath, async () => {
				await new Promise(r => setTimeout(r, 100));
				const conn = readConnection();
				conn.accessToken = 'A2';
				conn.refreshToken = 'R2';
				conn.expiresAt = Date.now() + 3600000;
				writeConnection(conn);
				await new Promise(r => setTimeout(r, 100));
			});

			const result = await apiRequest('/api/task');
			await holder;

			expect(result).toEqual({ ok: true });
			expect(refreshCalls).toBe(0);
			expect(authHeaders).toEqual(['Bearer A2']);
		} finally {
			server.stop();
		}
	});

	test('does not overwrite another workspace connection when refreshing', async () => {
		let refreshCalls = 0;
		const server = Bun.serve({
			port: 0,
			async fetch(req) {
				const url = new URL(req.url);
				if (url.pathname === '/oauth/token') {
					refreshCalls++;
					return Response.json({
						access_token: 'A2',
						refresh_token: 'R2',
						expires_in: 3600,
					});
				}
				return Response.json({ ok: true });
			},
		});

		try {
			const baseUrl = `http://127.0.0.1:${server.port}`;
			mkdirSync(tempDir, { recursive: true, mode: 0o700 });
			writeConnection({
				workspaceId: 'other-workspace',
				workspaceName: 'Other Workspace',
				accessToken: 'OTHER_A',
				refreshToken: 'OTHER_R',
				expiresAt: Date.now() + 3600000,
				baseUrl,
			});

			const result = await refreshTokensWithLock({
				baseUrl,
				workspaceId: 'ws1',
				accessToken: 'A1',
				refreshToken: 'R1',
				expiresAt: Date.now() - 1000,
			});

			expect(result.ok).toBe(true);
			expect(result.refreshed).toBe(true);
			expect(result.tokens.accessToken).toBe('A2');
			expect(refreshCalls).toBe(1);
			expect(readConnection()).toMatchObject({
				workspaceId: 'other-workspace',
				accessToken: 'OTHER_A',
				refreshToken: 'OTHER_R',
			});
		} finally {
			server.stop();
		}
	});
});
