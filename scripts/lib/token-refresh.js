/**
 * Coordinated OAuth refresh-token exchange for the CLI and daemon.
 *
 * Performs the expiry check inside connection.json.lock and re-reads the
 * persisted connection before spending a refresh token. With rotating refresh
 * tokens, a concurrent process may already have refreshed and saved new
 * tokens; those are adopted instead of calling /oauth/token a second time.
 */

import { mkdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { readConnection, writeConnection } from './connection.js';
import { withFileLock } from './filelock.js';

const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const REFRESH_LOCK_TIMEOUT_MS = 35_000;

/**
 * @param {number|undefined} expiresAt
 * @returns {boolean}
 */
export function isTokenFresh(expiresAt) {
	return Boolean(expiresAt && expiresAt > Date.now() + REFRESH_MARGIN_MS);
}

/**
 * Refresh the access token under connection.json.lock.
 *
 * Returns a result object instead of throwing so callers can keep their own
 * logging/error-reporting behavior.
 *
 * @param {{
 *   baseUrl: string,
 *   workspaceId?: string,
 *   accessToken?: string,
 *   refreshToken?: string,
 *   expiresAt?: number,
 *   timeoutMs?: number,
 * }} options
 * @returns {Promise<
 *   | { ok: true, tokens: { accessToken: string, refreshToken: string, expiresAt: number }, refreshed: boolean }
 *   | { ok: false, reason: 'no_refresh_token' }
 *   | { ok: false, reason: 'http_error', status: number }
 *   | { ok: false, reason: 'error', error: Error }
 * >}
 */
export async function refreshTokensWithLock({
	baseUrl,
	workspaceId,
	accessToken,
	refreshToken,
	expiresAt,
	timeoutMs = 30_000,
}) {
	const configDir = process.env.LIGHTSPRINT_CONFIG_DIR || join(homedir(), '.lightsprint');
	const lockPath = join(configDir, 'connection.json.lock');

	try {
		try { mkdirSync(configDir, { recursive: true, mode: 0o700 }); } catch {}
		return await withFileLock(lockPath, async () => {
			const conn = readConnection();
			const connMatchesWorkspace = Boolean(
				conn && (!workspaceId || !conn.workspaceId || conn.workspaceId === workspaceId)
			);

			// Another process may have refreshed while we waited for the lock.
			if (connMatchesWorkspace && conn.accessToken && isTokenFresh(conn.expiresAt)) {
				return {
					ok: true,
					refreshed: false,
					tokens: {
						accessToken: conn.accessToken,
						refreshToken: conn.refreshToken || refreshToken,
						expiresAt: conn.expiresAt,
					},
				};
			}

			const currentRefreshToken = connMatchesWorkspace && conn.accessToken === accessToken && conn.refreshToken
				? conn.refreshToken
				: refreshToken;
			if (!currentRefreshToken) {
				return { ok: false, reason: 'no_refresh_token' };
			}

			const response = await fetch(`${baseUrl}/oauth/token`, {
				method: 'POST',
				signal: AbortSignal.timeout(timeoutMs),
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					grant_type: 'refresh_token',
					refresh_token: currentRefreshToken,
				}),
			});

			if (!response.ok) {
				return { ok: false, reason: 'http_error', status: response.status };
			}

			const data = await response.json();
			const tokens = {
				accessToken: data.access_token,
				refreshToken: data.refresh_token || currentRefreshToken,
				expiresAt: Date.now() + (data.expires_in * 1000),
			};

			// Persist only when connection.json still belongs to this workspace so
			// we never overwrite another workspace's active connection.
			const latest = readConnection();
			const latestMatchesWorkspace = latest && (!workspaceId || !latest.workspaceId || latest.workspaceId === workspaceId);
			if (latestMatchesWorkspace) {
				latest.accessToken = tokens.accessToken;
				latest.refreshToken = tokens.refreshToken;
				latest.expiresAt = tokens.expiresAt;
				writeConnection(latest);
			}

			return { ok: true, tokens, refreshed: true };
		}, { timeoutMs: REFRESH_LOCK_TIMEOUT_MS });
	} catch (err) {
		return { ok: false, reason: 'error', error: err };
	}
}
