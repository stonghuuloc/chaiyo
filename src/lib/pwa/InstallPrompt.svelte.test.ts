import type { Shell } from '#lib/shell/template.js';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const page = $state({
	route: { id: '/(app)/(tabs)/today' as string | null },
	data: { shell: { template: 'tab-root' } as Shell | undefined }
});
vi.mock('$app/state', () => ({
	get page() {
		return page;
	}
}));

const { install } = await import('#lib/pwa/install.js');
const { updateToast } = await import('#lib/pwa/update-toast.svelte.js');
const { default: InstallPrompt } = await import('./InstallPrompt.svelte');

const T = 1796090410000;
const DAY = 24 * 60 * 60 * 1000;
const KEY = 'chaiyo.install-dismissed';
const INSTALL = 'Cài Chaiyo lên màn hình chính để mở nhanh như ứng dụng.';
const IOS = 'Thêm Chaiyo vào màn hình chính: nhấn Chia sẻ rồi chọn “Thêm vào MH chính”.';
const realMatchMedia = window.matchMedia;

let app: ReturnType<typeof mount> | undefined;

const bip = (outcome: 'accepted' | 'dismissed' = 'dismissed') => {
	const prompt = vi.fn(async () => {});
	window.dispatchEvent(
		Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
			prompt,
			userChoice: Promise.resolve({ outcome })
		})
	);
	return prompt;
};

const setStandalone = (value: boolean) =>
	Object.defineProperty(navigator, 'standalone', { value, configurable: true });

const show = () => {
	app = mount(InstallPrompt, { target: document.body });
	flushSync();
};

const drain = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
	flushSync();
};

const toast = () => document.querySelector('[role="status"]');
const button = () => document.querySelector<HTMLButtonElement>('[role="status"] button');

beforeAll(() => {
	install.listen(window);
});

beforeEach(() => {
	vi.setSystemTime(T);
});

afterEach(() => {
	window.dispatchEvent(new Event('appinstalled'));
	if (app) unmount(app);
	app = undefined;
	document.body.innerHTML = '';
	localStorage.clear();
	vi.useRealTimers();
	Reflect.deleteProperty(navigator, 'standalone');
	window.matchMedia = realMatchMedia;
	page.route.id = '/(app)/(tabs)/today';
	page.data.shell = { template: 'tab-root' };
	updateToast.open = false;
});

describe('InstallPrompt install offer', () => {
	it('Given_BipOnToday_When_Mount_Then_InstallTextAndCaiDat', () => {
		// Arrange
		bip();

		// Act
		show();

		// Assert
		expect(toast()?.textContent).toContain(INSTALL);
		expect(button()?.textContent?.trim()).toBe('Cài đặt');
		expect(toast()?.querySelector('use')?.getAttribute('href')).toBe('#i-regular-download-simple');
	});

	it('Given_InstallToast_When_TapDismissedChoice_Then_PromptOnceAndStamped', async () => {
		// Arrange
		const prompt = bip('dismissed');
		show();

		// Act
		button()?.click();
		await drain();

		// Assert
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(localStorage.getItem(KEY)).toBe('1796090410000');
		expect(toast()).toBeNull();
	});

	it('Given_InstallToast_When_TapAcceptedChoice_Then_NoStampAndClosed', async () => {
		// Arrange
		const prompt = bip('accepted');
		show();

		// Act
		button()?.click();
		await drain();

		// Assert
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(localStorage.getItem(KEY)).toBeNull();
		expect(toast()).toBeNull();
	});

	it('Given_PromptRejects_When_Tap_Then_NoUnhandledRejectionNoStampClosed', async () => {
		// Arrange
		const prompt = vi.fn(async () => {
			throw new Error('NotAllowedError');
		});
		window.dispatchEvent(
			Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
				prompt,
				userChoice: Promise.resolve({ outcome: 'dismissed' as const })
			})
		);
		const unhandled = vi.fn();
		window.addEventListener('unhandledrejection', unhandled);
		process.on('unhandledRejection', unhandled);
		show();

		// Act
		button()?.click();
		await drain();
		await new Promise((r) => setTimeout(r, 0));

		// Assert
		window.removeEventListener('unhandledrejection', unhandled);
		process.off('unhandledRejection', unhandled);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(unhandled).not.toHaveBeenCalled();
		expect(localStorage.getItem(KEY)).toBeNull();
		expect(toast()).toBeNull();
	});

	it('Given_InstallToast_When_10000ms_Then_ClosedNoStamp', async () => {
		// Arrange
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		vi.setSystemTime(T);
		bip();
		show();
		vi.advanceTimersByTime(9999);
		const before = toast();

		// Act
		vi.advanceTimersByTime(1);
		await drain();

		// Assert
		expect(before).not.toBeNull();
		expect(toast()).toBeNull();
		expect(localStorage.getItem(KEY)).toBeNull();
	});

	it('Given_AppInstalled_When_Dispatch_Then_ToastCloses', async () => {
		// Arrange
		bip();
		show();
		const before = toast();

		// Act
		window.dispatchEvent(new Event('appinstalled'));
		await drain();

		// Assert
		expect(before).not.toBeNull();
		expect(toast()).toBeNull();
	});
});

describe('InstallPrompt route rule', () => {
	it('Given_BipOnLessonHub_When_Mount_Then_NoToast', () => {
		// Arrange
		page.route.id = '/(app)/lesson/[id]';
		page.data.shell = { template: 'pushed', section: 'roadmap' };
		bip();

		// Act
		show();

		// Assert
		expect(toast()).toBeNull();
	});

	it('Given_BipOnFocusTemplate_When_Mount_Then_NoToast', () => {
		// Arrange
		page.route.id = '/(app)/practice/session';
		page.data.shell = { template: 'focus' };
		bip();

		// Act
		show();

		// Assert
		expect(toast()).toBeNull();
	});

	it('Given_LessonThenToday_When_RouteChanges_Then_ToastAppears', () => {
		// Arrange
		page.route.id = '/(app)/lesson/[id]';
		page.data.shell = { template: 'pushed', section: 'roadmap' };
		bip();
		show();
		const before = toast();

		// Act
		page.route.id = '/(app)/(tabs)/today';
		page.data.shell = { template: 'tab-root' };
		flushSync();

		// Assert
		expect(before).toBeNull();
		expect(toast()?.textContent).toContain(INSTALL);
	});
});

describe('InstallPrompt iOS hint', () => {
	it('Given_IosTab_When_Mount_Then_HintAndDaHieu', () => {
		// Arrange
		setStandalone(false);

		// Act
		show();

		// Assert
		expect(toast()?.textContent).toContain(IOS);
		expect(button()?.textContent?.trim()).toBe('Đã hiểu');
	});

	it('Given_IosHint_When_TapDaHieu_Then_Stamped', async () => {
		// Arrange
		setStandalone(false);
		show();

		// Act
		button()?.click();
		await drain();

		// Assert
		expect(localStorage.getItem(KEY)).toBe('1796090410000');
		expect(toast()).toBeNull();
	});

	it('Given_NavigatorStandaloneTrue_When_Mount_Then_NoToast', () => {
		// Arrange
		setStandalone(true);
		bip();

		// Act
		show();

		// Assert
		expect(toast()).toBeNull();
	});

	it('Given_DisplayModeStandalone_When_Mount_Then_NoToast', () => {
		// Arrange
		window.matchMedia = (q: string) => ({
			...realMatchMedia(q),
			matches: q === '(display-mode: standalone)'
		});
		bip();

		// Act
		show();

		// Assert
		expect(toast()).toBeNull();
	});
});

describe('InstallPrompt dismissal', () => {
	it('Given_DismissedOneDayAgo_When_Mount_Then_NoToast', () => {
		// Arrange
		localStorage.setItem(KEY, String(T - DAY));
		bip();

		// Act
		show();

		// Assert
		expect(toast()).toBeNull();
	});

	it('Given_Dismissed31DaysAgo_When_Mount_Then_Toast', () => {
		// Arrange
		localStorage.setItem(KEY, String(T - 31 * DAY));
		bip();

		// Act
		show();

		// Assert
		expect(toast()?.textContent).toContain(INSTALL);
	});
});

describe('InstallPrompt and update toast', () => {
	it('Given_UpdateToastOpen_When_InstallReady_Then_InstallClosed', async () => {
		// Arrange
		updateToast.open = true;
		bip();
		show();
		const before = toast();

		// Act
		updateToast.open = false;
		await drain();

		// Assert
		expect(before).toBeNull();
		expect(toast()?.textContent).toContain(INSTALL);
	});
});
