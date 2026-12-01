import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const page = $state({ route: { id: '/(app)/(tabs)/today' as string | null } });
vi.mock('$app/state', () => ({
	get page() {
		return page;
	}
}));

const { updateToast } = await import('#lib/pwa/update-toast.svelte.js');
const { default: UpdatePrompt } = await import('./UpdatePrompt.svelte');

const READY = 'Đã có bản Chaiyo mới.';

let app: ReturnType<typeof mount> | undefined;

const stubWorker = () => {
	const postMessage = vi.fn();
	const registration = Object.assign(new EventTarget(), {
		waiting: Object.assign(new EventTarget(), { postMessage, state: 'installed' }),
		installing: null,
		update: vi.fn(async () => {})
	});
	const container = Object.assign(new EventTarget(), {
		controller: {},
		getRegistration: async () => registration
	});
	Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
	return postMessage;
};

const drain = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
	flushSync();
};

const show = async () => {
	app = mount(UpdatePrompt, { target: document.body });
	flushSync();
	await drain();
};

const toast = () => document.querySelector('[role="status"]');
const button = () => document.querySelector<HTMLButtonElement>('[role="status"] button');

afterEach(() => {
	if (app) unmount(app);
	app = undefined;
	document.body.innerHTML = '';
	vi.useRealTimers();
	Reflect.deleteProperty(navigator, 'serviceWorker');
	page.route.id = '/(app)/(tabs)/today';
});

describe('UpdatePrompt', () => {
	it('Given_WaitingOnTabRoute_When_Mount_Then_ToastShowsReadyAndReload', async () => {
		// Arrange
		stubWorker();

		// Act
		await show();

		// Assert
		expect(toast()?.querySelector('span')?.textContent).toBe(READY);
		expect(button()?.textContent?.trim()).toBe('Tải lại');
		expect(toast()?.querySelector('svg')).toBeNull();
	});

	it('Given_NoServiceWorker_When_Mount_Then_NoToast', async () => {
		// Arrange
		Reflect.deleteProperty(navigator, 'serviceWorker');

		// Act
		await show();

		// Assert
		expect('serviceWorker' in navigator).toBe(false);
		expect(toast()).toBeNull();
	});

	it('Given_WaitingOnLessonRoute_When_Mount_Then_NoToast', async () => {
		// Arrange
		stubWorker();
		page.route.id = '/(app)/lesson/[id]/[section]';

		// Act
		await show();

		// Assert
		expect(toast()).toBeNull();
	});

	it('Given_LessonRoute_When_RouteBecomesToday_Then_ToastShows', async () => {
		// Arrange
		stubWorker();
		page.route.id = '/(app)/lesson/[id]';
		await show();
		const before = toast();

		// Act
		page.route.id = '/(app)/(tabs)/today';
		flushSync();

		// Assert
		expect(before).toBeNull();
		expect(toast()?.textContent).toContain(READY);
	});

	it('Given_Toast_When_TapReload_Then_PostMessageOnce', async () => {
		// Arrange
		const postMessage = stubWorker();
		await show();

		// Act
		button()?.click();
		flushSync();

		// Assert
		expect(postMessage).toHaveBeenCalledTimes(1);
		expect(postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' });
	});

	it('Given_Toast_When_10000msPass_Then_ClosedAndStaysClosed', async () => {
		// Arrange
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const postMessage = stubWorker();
		await show();
		vi.advanceTimersByTime(9999);
		const before = toast();

		// Act
		vi.advanceTimersByTime(1);
		flushSync();
		page.route.id = '/(app)/lesson/[id]';
		flushSync();
		page.route.id = '/(app)/(tabs)/today';
		await drain();

		// Assert
		expect(before).not.toBeNull();
		expect(toast()).toBeNull();
		expect(postMessage).not.toHaveBeenCalled();
	});

	it('Given_ToastOpen_Then_SharedFlagTrue_AfterClose_False', async () => {
		// Arrange
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		stubWorker();
		await show();
		const open = updateToast.open;

		// Act
		vi.advanceTimersByTime(10000);
		flushSync();

		// Assert
		expect(open).toBe(true);
		expect(updateToast.open).toBe(false);
	});
});
