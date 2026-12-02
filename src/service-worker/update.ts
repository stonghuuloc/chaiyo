export const SKIP_WAITING = 'skip-waiting';

export function isSkipWaiting(data: unknown): boolean {
	return typeof data === 'object' && data !== null && 'type' in data && data.type === SKIP_WAITING;
}
