import { describe, expect, it, vi } from 'vitest';
import { isSkipWaiting } from '../../service-worker/update';
import { applyUpdate, inLesson, watchUpdate } from './update';

class FakeWorker extends EventTarget {
	state: ServiceWorkerState = 'installing';
	postMessage = vi.fn();
	install() {
		this.state = 'installed';
		this.dispatchEvent(new Event('statechange'));
	}
}

class FakeReg extends EventTarget {
	waiting: FakeWorker | null = null;
	installing: FakeWorker | null = null;
	update = vi.fn(async () => {});
}

class FakeContainer extends EventTarget {
	controller: object | null;
	reg: FakeReg | undefined;
	constructor(controller: boolean, reg: FakeReg | undefined = new FakeReg()) {
		super();
		this.controller = controller ? {} : null;
		this.reg = reg;
	}
	getRegistration = async () => this.reg;
}

class FakeDoc extends EventTarget {
	visibilityState: DocumentVisibilityState = 'visible';
	show(state: DocumentVisibilityState) {
		this.visibilityState = state;
		this.dispatchEvent(new Event('visibilitychange'));
	}
}

const asSw = (c: FakeContainer) => c as unknown as ServiceWorkerContainer;
const asDoc = (d: FakeDoc) => d as unknown as Document;
const asWorker = (w: FakeWorker) => w as unknown as ServiceWorker;

const flush = async () => {
	for (let i = 0; i < 5; i++) await Promise.resolve();
};

const watch = async (sw: FakeContainer, doc = new FakeDoc()) => {
	const onWaiting = vi.fn();
	const cleanup = watchUpdate(asSw(sw), asDoc(doc), onWaiting);
	await flush();
	return { onWaiting, cleanup, doc };
};

describe('watchUpdate', () => {
	it('Given_WaitingAndController_When_Watch_Then_CallsOnce', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const waiting = new FakeWorker();
		sw.reg!.waiting = waiting;

		// Act
		const { onWaiting } = await watch(sw);

		// Assert
		expect(onWaiting).toHaveBeenCalledTimes(1);
		expect(onWaiting).toHaveBeenCalledWith(waiting);
	});

	it('Given_WaitingNoController_When_Watch_Then_NoCall', async () => {
		// Arrange
		const sw = new FakeContainer(false);
		sw.reg!.waiting = new FakeWorker();

		// Act
		const { onWaiting } = await watch(sw);

		// Assert
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_InstallingAtLoad_When_Installed_Then_Calls', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const installing = new FakeWorker();
		sw.reg!.installing = installing;
		const { onWaiting } = await watch(sw);

		// Act
		installing.install();

		// Assert
		expect(onWaiting).toHaveBeenCalledTimes(1);
		expect(onWaiting).toHaveBeenCalledWith(installing);
	});

	it('Given_UpdateFoundInstalledWithController_When_StateChange_Then_Calls', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const { onWaiting } = await watch(sw);
		const next = new FakeWorker();
		sw.reg!.installing = next;
		sw.reg!.dispatchEvent(new Event('updatefound'));

		// Act
		next.install();

		// Assert
		expect(onWaiting).toHaveBeenCalledTimes(1);
		expect(onWaiting).toHaveBeenCalledWith(next);
	});

	it('Given_InstallingAtLoad_When_Redundant_Then_NoCall', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const installing = new FakeWorker();
		sw.reg!.installing = installing;
		const { onWaiting } = await watch(sw);

		// Act
		installing.state = 'redundant';
		installing.dispatchEvent(new Event('statechange'));

		// Assert
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_UpdateFoundNoInstalling_When_Fired_Then_NoThrowNoCall', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const { onWaiting } = await watch(sw);

		// Act
		const act = () => sw.reg!.dispatchEvent(new Event('updatefound'));

		// Assert
		expect(act).not.toThrow();
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_InstalledNoController_When_StateChange_Then_NoCall', async () => {
		// Arrange
		const sw = new FakeContainer(false);
		const { onWaiting } = await watch(sw);
		const next = new FakeWorker();
		sw.reg!.installing = next;
		sw.reg!.dispatchEvent(new Event('updatefound'));

		// Act
		next.install();

		// Assert
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_NoServiceWorker_When_Watch_Then_NoThrowNoCall', async () => {
		// Arrange
		const onWaiting = vi.fn();

		// Act
		const cleanup = watchUpdate(undefined, asDoc(new FakeDoc()), onWaiting);
		await flush();

		// Assert
		expect(cleanup).not.toThrow();
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_NoRegistration_When_Watch_Then_NoCall', async () => {
		// Arrange
		const sw = new FakeContainer(true, undefined);
		sw.reg = undefined;

		// Act
		const { onWaiting } = await watch(sw);

		// Assert
		expect(onWaiting).not.toHaveBeenCalled();
	});

	it('Given_Visible_When_VisibilityChange_Then_UpdateOnce', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const { doc } = await watch(sw);

		// Act
		doc.show('visible');

		// Assert
		expect(sw.reg!.update).toHaveBeenCalledTimes(1);
	});

	it('Given_Hidden_When_VisibilityChange_Then_NoUpdate', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const { doc } = await watch(sw);

		// Act
		doc.show('hidden');

		// Assert
		expect(sw.reg!.update).not.toHaveBeenCalled();
	});

	it('Given_UpdateRejects_When_Visible_Then_Swallowed', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		sw.reg!.update.mockRejectedValueOnce(new Error('offline'));
		const { doc } = await watch(sw);
		const unhandled = vi.fn();
		process.on('unhandledRejection', unhandled);

		// Act
		doc.show('visible');
		await new Promise((r) => setTimeout(r, 0));
		process.off('unhandledRejection', unhandled);

		// Assert
		expect(sw.reg!.update).toHaveBeenCalledTimes(1);
		expect(unhandled).not.toHaveBeenCalled();
	});

	it('Given_Cleanup_When_Called_Then_ListenersRemoved', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const installing = new FakeWorker();
		sw.reg!.installing = installing;
		const targets = [sw.reg!, installing];
		const doc = new FakeDoc();
		const added = [...targets, doc].map((t) => vi.spyOn(t, 'addEventListener'));
		const removed = [...targets, doc].map((t) => vi.spyOn(t, 'removeEventListener'));
		const { cleanup, onWaiting } = await watch(sw, doc);

		// Act
		cleanup();
		installing.install();
		doc.show('visible');

		// Assert
		expect(added.map((s) => s.mock.calls.length)).toEqual([1, 1, 1]);
		expect(removed.map((s) => s.mock.calls)).toEqual(added.map((s) => s.mock.calls));
		expect(onWaiting).not.toHaveBeenCalled();
		expect(sw.reg!.update).not.toHaveBeenCalled();
	});

	it('Given_ReportedWaiting_When_Redundant_Then_Cleared', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const waiting = new FakeWorker();
		waiting.state = 'installed';
		sw.reg!.waiting = waiting;
		const { onWaiting } = await watch(sw);

		// Act
		waiting.state = 'redundant';
		waiting.dispatchEvent(new Event('statechange'));

		// Assert
		expect(onWaiting.mock.calls).toEqual([[waiting], [null]]);
	});

	it('Given_NewerWaiting_When_OlderRedundant_Then_NewerKept', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const older = new FakeWorker();
		older.state = 'installed';
		sw.reg!.waiting = older;
		const { onWaiting } = await watch(sw);
		const newer = new FakeWorker();
		sw.reg!.installing = newer;
		sw.reg!.dispatchEvent(new Event('updatefound'));
		newer.install();

		// Act
		older.state = 'redundant';
		older.dispatchEvent(new Event('statechange'));

		// Assert
		expect(onWaiting.mock.calls).toEqual([[older], [newer]]);
	});

	it('Given_CleanupBeforeRegistration_When_Resolved_Then_NoListeners', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		const add = vi.spyOn(sw.reg!, 'addEventListener');
		const onWaiting = vi.fn();

		// Act
		watchUpdate(asSw(sw), asDoc(new FakeDoc()), onWaiting)();
		await flush();

		// Assert
		expect(add).not.toHaveBeenCalled();
	});
});

describe('applyUpdate', () => {
	it('Given_Apply_When_Called_Then_PostsSkipWaiting', () => {
		// Arrange
		const sw = new FakeContainer(true);
		const worker = new FakeWorker();

		// Act
		applyUpdate(asSw(sw), asWorker(worker), vi.fn());

		// Assert
		expect(worker.postMessage).toHaveBeenCalledTimes(1);
		expect(isSkipWaiting(worker.postMessage.mock.calls[0][0])).toBe(true);
	});

	it('Given_Applied_When_ControllerChangeTwice_Then_ReloadOnce', () => {
		// Arrange
		const sw = new FakeContainer(true);
		const reload = vi.fn();
		applyUpdate(asSw(sw), asWorker(new FakeWorker()), reload);

		// Act
		sw.dispatchEvent(new Event('controllerchange'));
		sw.dispatchEvent(new Event('controllerchange'));

		// Assert
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it('Given_ControllerIsWorker_When_Apply_Then_ReloadOnceNoPost', () => {
		// Arrange
		const sw = new FakeContainer(true);
		const worker = new FakeWorker();
		worker.state = 'activated';
		sw.controller = worker;
		const reload = vi.fn();

		// Act
		applyUpdate(asSw(sw), asWorker(worker), reload);
		sw.dispatchEvent(new Event('controllerchange'));

		// Assert
		expect(reload).toHaveBeenCalledTimes(1);
		expect(worker.postMessage).not.toHaveBeenCalled();
	});

	it('Given_WorkerActivatingOrActivated_When_Apply_Then_ReloadOnce', () => {
		// Arrange
		const states: ServiceWorkerState[] = ['activating', 'activated'];

		// Act
		const reloads = states.map((state) => {
			const sw = new FakeContainer(true);
			const worker = new FakeWorker();
			worker.state = state;
			const reload = vi.fn();
			applyUpdate(asSw(sw), asWorker(worker), reload);
			return reload.mock.calls.length;
		});

		// Assert
		expect(reloads).toEqual([1, 1]);
	});

	it('Given_NotApplied_When_ControllerChange_Then_NoReload', async () => {
		// Arrange
		const sw = new FakeContainer(true);
		sw.reg!.waiting = new FakeWorker();
		const reload = vi.fn();
		vi.stubGlobal('location', { reload });
		await watch(sw);

		// Act
		sw.dispatchEvent(new Event('controllerchange'));

		// Assert
		expect(reload).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});
});

describe('inLesson', () => {
	it('Given_RouteIds_When_InLesson_Then_Matches', () => {
		// Arrange
		const ids = [
			'/(app)/lesson/[id]',
			'/(app)/lesson/[id]/[section]',
			'/(app)/(tabs)/today',
			'/(app)/lessons-x',
			null
		];

		// Act
		const values = ids.map(inLesson);

		// Assert
		expect(values).toEqual([true, true, false, false, false]);
	});
});
