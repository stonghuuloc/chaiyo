export const DISMISS_KEY = 'chaiyo.install-dismissed';
export const QUIET_MS = 30 * 24 * 60 * 60 * 1000;

export function readDismissed(storage: Pick<Storage, 'getItem'>): number | null {
	try {
		const raw = storage.getItem(DISMISS_KEY);
		if (raw === null) return null;
		const value = Number(raw);
		return Number.isFinite(value) ? value : null;
	} catch {
		return null;
	}
}

export function markDismissed(storage: Pick<Storage, 'setItem'>, now: number): void {
	try {
		storage.setItem(DISMISS_KEY, String(now));
	} catch {
		return;
	}
}
