export const DAYS_KEY = 'chaiyo:usage-days';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function readDays(store: Store): 7 | 30 {
	try {
		return store.getItem(DAYS_KEY) === '30' ? 30 : 7;
	} catch {
		return 7;
	}
}

export function saveDays(store: Store, days: 7 | 30) {
	try {
		store.setItem(DAYS_KEY, String(days));
	} catch {
		return;
	}
}
