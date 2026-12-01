import { describe, expect, it, vi } from 'vitest';
import {
	createInstallSource,
	DISMISS_KEY,
	isIosTab,
	isStandalone,
	markDismissed,
	offerFor,
	readDismissed
} from './install';

const fakeStorage = (seed?: string) => {
	const map = new Map<string, string>(seed === undefined ? [] : [[DISMISS_KEY, seed]]);
	return {
		map,
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v)
	};
};

const throwing = {
	getItem: (): string | null => {
		throw new Error('blocked');
	},
	setItem: (): void => {
		throw new Error('quota');
	}
};

describe('readDismissed', () => {
	it('Given_StoredEpoch_When_Read_Then_Number', () => {
		// Arrange
		const storage = fakeStorage('1796090410000');

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBe(1796090410000);
	});

	it('Given_Missing_When_Read_Then_Null', () => {
		// Arrange
		const storage = fakeStorage();

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});

	it('Given_Abc_When_Read_Then_Null', () => {
		// Arrange
		const storage = fakeStorage('abc');

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});

	it('Given_GetItemThrows_When_Read_Then_Null', () => {
		// Arrange
		const storage = throwing;

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});
});

describe('markDismissed', () => {
	it('Given_Now_When_Mark_Then_WritesDecimalString', () => {
		// Arrange
		const storage = fakeStorage();

		// Act
		markDismissed(storage, 1796090410000);

		// Assert
		expect(storage.map.get('chaiyo.install-dismissed')).toBe('1796090410000');
	});

	it('Given_SetItemThrows_When_Mark_Then_NoThrow', () => {
		// Arrange
		const storage = throwing;

		// Act
		const act = () => markDismissed(storage, 1796090410000);

		// Assert
		expect(act).not.toThrow();
	});
});

const T = 1796090410000;
const base = {
	now: T,
	dismissedAt: null,
	standalone: false,
	iosTab: false,
	hasPrompt: true,
	routeId: '/(app)/(tabs)/today',
	template: 'tab-root' as const
};

describe('offerFor', () => {
	it('Given_PromptOnToday_When_Offer_Then_Install', () => {
		// Arrange
		const o = { ...base };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBe('install');
	});

	it('Given_IosTabNoPrompt_When_Offer_Then_Ios', () => {
		// Arrange
		const o = { ...base, hasPrompt: false, iosTab: true };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBe('ios');
	});

	it('Given_Standalone_When_Offer_Then_NullForBoth', () => {
		// Arrange
		const install = { ...base, standalone: true };
		const ios = { ...base, standalone: true, hasPrompt: false, iosTab: true };

		// Act
		const offers = [offerFor(install), offerFor(ios)];

		// Assert
		expect(offers).toEqual([null, null]);
	});

	it('Given_LessonHubRoute_When_Offer_Then_Null', () => {
		// Arrange
		const o = { ...base, routeId: '/(app)/lesson/[id]', template: 'pushed' as const };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBeNull();
	});

	it('Given_LessonSectionRoute_When_Offer_Then_Null', () => {
		// Arrange
		const o = { ...base, routeId: '/(app)/lesson/[id]/[section]', template: 'focus' as const };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBeNull();
	});

	it('Given_FocusTemplate_When_Offer_Then_Null', () => {
		// Arrange
		const o = { ...base, routeId: '/(app)/practice/session', template: 'focus' as const };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBeNull();
	});

	it('Given_Dismissed29d23h59m59s999ms_When_Offer_Then_Null', () => {
		// Arrange
		const o = { ...base, dismissedAt: T, now: T + 2591999999 };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBeNull();
	});

	it('Given_Dismissed30dExact_When_Offer_Then_Install', () => {
		// Arrange
		const o = { ...base, dismissedAt: T, now: T + 2592000000 };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBe('install');
	});

	it('Given_NoPromptNotIos_When_Offer_Then_Null', () => {
		// Arrange
		const o = { ...base, hasPrompt: false, routeId: null, template: undefined };

		// Act
		const offer = offerFor(o);

		// Assert
		expect(offer).toBeNull();
	});
});

const match = (matches: boolean) => () => ({ matches });

describe('isStandalone', () => {
	it('Given_NavigatorStandaloneTrue_When_Check_Then_True', () => {
		// Arrange
		const nav = { standalone: true };

		// Act
		const value = isStandalone(nav, match(false));

		// Assert
		expect(value).toBe(true);
	});

	it('Given_DisplayModeMatches_When_Check_Then_True', () => {
		// Arrange
		const queries: string[] = [];
		const media = (q: string) => (queries.push(q), { matches: true });

		// Act
		const value = isStandalone({}, media);

		// Assert
		expect(value).toBe(true);
		expect(queries).toEqual(['(display-mode: standalone)']);
	});

	it('Given_NoFlagNoMatch_When_Check_Then_False', () => {
		// Arrange
		const nav = {};

		// Act
		const value = isStandalone(nav, match(false));

		// Assert
		expect(value).toBe(false);
	});
});

describe('isIosTab', () => {
	it('Given_StandaloneFalse_When_Check_Then_True', () => {
		// Arrange
		const nav = { standalone: false };

		// Act
		const value = isIosTab(nav);

		// Assert
		expect(value).toBe(true);
	});

	it('Given_NoFlag_When_Check_Then_False', () => {
		// Arrange
		const nav = {};

		// Act
		const value = isIosTab(nav);

		// Assert
		expect(value).toBe(false);
	});

	it('Given_StandaloneTrue_When_Check_Then_False', () => {
		// Arrange
		const nav = { standalone: true };

		// Act
		const value = isIosTab(nav);

		// Assert
		expect(value).toBe(false);
	});
});

const bip = (outcome: 'accepted' | 'dismissed' = 'dismissed') => {
	const prompt = vi.fn(async () => {});
	const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
		prompt,
		userChoice: Promise.resolve({ outcome })
	});
	return { event, prompt };
};

const listening = () => {
	const target = new EventTarget();
	const source = createInstallSource();
	source.listen(target);
	return { target, source };
};

describe('createInstallSource', () => {
	it('Given_Bip_When_Dispatch_Then_PreventDefaultKeptNotified', () => {
		// Arrange
		const { target, source } = listening();
		const fn = vi.fn();
		source.subscribe(fn);
		const { event } = bip();

		// Act
		target.dispatchEvent(event);

		// Assert
		expect(event.defaultPrevented).toBe(true);
		expect(source.has()).toBe(true);
		expect(fn).toHaveBeenCalledTimes(1);
	});

	it('Given_Kept_When_Prompt_Then_CallsOnceReturnsOutcomeAndEmpties', async () => {
		// Arrange
		const { target, source } = listening();
		const { event, prompt } = bip('dismissed');
		target.dispatchEvent(event);

		// Act
		const first = await source.prompt();
		const second = await source.prompt();

		// Assert
		expect(first).toBe('dismissed');
		expect(second).toBeNull();
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(source.has()).toBe(false);
	});

	it('Given_None_When_Prompt_Then_Null', async () => {
		// Arrange
		const { source } = listening();

		// Act
		const outcome = await source.prompt();

		// Assert
		expect(outcome).toBeNull();
	});

	it('Given_Kept_When_AppInstalled_Then_EmptyAndNotified', () => {
		// Arrange
		const { target, source } = listening();
		target.dispatchEvent(bip().event);
		const fn = vi.fn();
		source.subscribe(fn);

		// Act
		target.dispatchEvent(new Event('appinstalled'));

		// Assert
		expect(source.has()).toBe(false);
		expect(fn).toHaveBeenCalledTimes(1);
	});

	it('Given_Unsubscribed_When_Dispatch_Then_NotCalled', () => {
		// Arrange
		const { target, source } = listening();
		const fn = vi.fn();
		const off = source.subscribe(fn);
		off();

		// Act
		target.dispatchEvent(bip().event);

		// Assert
		expect(fn).not.toHaveBeenCalled();
	});
});
