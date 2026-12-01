type Target = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
type Sw = Pick<
	ServiceWorkerContainer,
	'getRegistration' | 'controller' | 'addEventListener' | 'removeEventListener'
>;

export function watchUpdate(
	sw: Sw | undefined,
	doc: Pick<Document, 'visibilityState'> & Target,
	onWaiting: (worker: ServiceWorker) => void
): () => void {
	if (!sw) return () => {};
	const hadController = !!sw.controller;
	const offs: (() => void)[] = [];
	let stopped = false;
	const on = (target: Target, type: string, fn: () => void) => {
		target.addEventListener(type, fn);
		offs.push(() => target.removeEventListener(type, fn));
	};
	const track = (worker: ServiceWorker | null) => {
		if (!worker) return;
		on(worker, 'statechange', () => {
			if (worker.state === 'installed') onWaiting(worker);
		});
	};
	void sw.getRegistration().then((reg) => {
		if (stopped || !reg || !hadController) return;
		if (reg.waiting) onWaiting(reg.waiting);
		else track(reg.installing);
		on(reg, 'updatefound', () => track(reg.installing));
		on(doc, 'visibilitychange', () => {
			if (doc.visibilityState === 'visible') reg.update().catch(() => {});
		});
	});
	return () => {
		stopped = true;
		offs.forEach((off) => off());
	};
}

export function applyUpdate(
	sw: Pick<ServiceWorkerContainer, 'addEventListener'>,
	worker: Pick<ServiceWorker, 'postMessage'>,
	reload: () => void
): void {
	let done = false;
	sw.addEventListener('controllerchange', () => {
		if (done) return;
		done = true;
		reload();
	});
	worker.postMessage({ type: 'skip-waiting' });
}

export const inLesson = (routeId: string | null): boolean =>
	!!routeId && /^\/\(app\)\/lesson\/\[id\](\/|$)/.test(routeId);
