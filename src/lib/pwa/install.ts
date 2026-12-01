import type { Shell } from '#lib/shell/template.js';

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

export type Offer = 'install' | 'ios' | null;

export function offerFor(o: {
	now: number;
	dismissedAt: number | null;
	standalone: boolean;
	iosTab: boolean;
	hasPrompt: boolean;
	routeId: string | null;
	template?: Shell['template'];
}): Offer {
	if (o.standalone) return null;
	if (o.routeId?.startsWith('/(app)/lesson') || o.template === 'focus') return null;
	if (o.dismissedAt !== null && o.now - o.dismissedAt < QUIET_MS) return null;
	if (o.hasPrompt) return 'install';
	return o.iosTab ? 'ios' : null;
}

export function isStandalone(
	nav: { standalone?: boolean },
	match: (q: string) => { matches: boolean }
): boolean {
	return nav.standalone === true || match('(display-mode: standalone)').matches;
}

export function isIosTab(nav: { standalone?: boolean }): boolean {
	return nav.standalone === false;
}
