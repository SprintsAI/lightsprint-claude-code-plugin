/**
 * Maps Claude Code task statuses → Lightsprint project statuses.
 *
 * Claude Code: pending → in_progress → completed (+ deleted, which has no mapping)
 * Lightsprint: backlog → in_progress → done
 */

const CC_TO_LS = {
	'pending': 'backlog',
	'in_progress': 'in_progress',
	'completed': 'done'
};

/**
 * Map a Claude Code task status to a Lightsprint status.
 * @param {string} ccStatus
 * @returns {string | undefined}
 */
export function ccToLsStatus(ccStatus) {
	return CC_TO_LS[ccStatus];
}
