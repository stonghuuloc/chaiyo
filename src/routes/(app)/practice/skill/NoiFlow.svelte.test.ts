import { m } from '#lib/paraglide/messages.js';
import type { NoiInput, NoiOutcome, NoiResult } from '#lib/grade/client.js';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import NoiFlow from './NoiFlow.svelte';

vi.mock('#lib/speak/wav.js', () => ({
	toWav: vi.fn(async () => new Blob(['w'], { type: 'audio/wav' }))
}));

class FakeContext {
	close = vi.fn(async () => {});
	createAnalyser() {
		return { fftSize: 1024, getByteTimeDomainData: (buf: Uint8Array) => buf.fill(200) };
	}
	createMediaStreamSource() {
		return { connect: () => {} };
	}
}

class FakeRecorder {
	state: 'inactive' | 'recording' = 'inactive';
	mimeType = 'audio/webm';
	ondataavailable: ((e: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	start() {
		this.state = 'recording';
	}
	stop() {
		this.state = 'inactive';
		this.ondataavailable?.({ data: new Blob(['pcm']) });
		this.onstop?.();
	}
}

const crit = (score: number, feedback_vi: string) => ({ score, feedback_vi });
const RESULT: NoiResult = {
	transcript: '我家有三口人。',
	pronunciation: 99,
	fluency: 99,
	rubric: {
		task: crit(90, 'Trả lời đúng câu hỏi.'),
		grammar: crit(85, 'Câu đúng ngữ pháp.'),
		vocab: crit(80, 'Dùng từ HSK 1 phù hợp.'),
		length: crit(60, 'Hơi ngắn, nói thêm một câu.')
	},
	points: [],
	feedback_vi: 'Bạn nói rõ, thử nói dài hơn.',
	label: 'điểm ước tính'
};
const RETELL: NoiResult = {
	...RESULT,
	transcript: '王丽是老师。',
	points: [
		{ text: '王丽', hit: true },
		{ text: '是老师', hit: true },
		{ text: '女儿五岁', hit: false }
	]
};

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;
let grade: Mock<(input: NoiInput) => Promise<NoiOutcome>>;
let getUserMedia: Mock;
let tracks: { stop: Mock }[];

const mountFlow = (level = 1) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(NoiFlow, { target, props: { level, grade } }) as Record<string, unknown>;
	flushSync();
};

const settle = async () => {
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
};

const q = (s: string) => target!.querySelector<HTMLElement>(s);
const qa = (s: string) => [...target!.querySelectorAll<HTMLElement>(s)];
const text = () => target!.textContent ?? '';
const holdButton = () => qa('button').find((b) => b.closest('[role="presentation"]'))!;
const buttonNamed = (name: string) => qa('button, a').find((b) => b.textContent?.trim() === name);

const hold = async (ms: number) => {
	holdButton().dispatchEvent(new Event('pointerdown', { bubbles: true }));
	await settle();
	await vi.advanceTimersByTimeAsync(ms);
	flushSync();
	holdButton().dispatchEvent(new Event('pointerup', { bubbles: true }));
	await settle();
};

const pending = () => {
	const { promise, resolve } = Promise.withResolvers<NoiOutcome>();
	grade.mockImplementation(() => promise);
	return resolve;
};

const toRetell = async () => {
	await hold(1_000);
	buttonNamed(m.chy58s2_next())!.click();
	flushSync();
};

beforeEach(() => {
	vi.useFakeTimers({
		toFake: [
			'requestAnimationFrame',
			'cancelAnimationFrame',
			'performance',
			'setTimeout',
			'clearTimeout'
		]
	});
	vi.stubGlobal('AudioContext', FakeContext);
	vi.stubGlobal('MediaRecorder', FakeRecorder);
	tracks = [];
	getUserMedia = vi.fn(async () => {
		const track = { stop: vi.fn() };
		tracks.push(track);
		return { getTracks: () => [track] };
	});
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
	grade = vi.fn(async () => ({ ok: true as const, result: RESULT }));
});

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('NoiFlow', () => {
	it('Given_Hsk1_Then_PromptH1FamilyHoldButton', () => {
		mountFlow();
		const prompt = q('[data-part="prompt"]')!;
		expect(prompt.textContent).toContain(m.chy58s2_prompt());
		expect(prompt.querySelector('[lang="zh"]')!.textContent).toBe('你家有几口人？');
		expect(prompt.textContent).toContain('Nhà bạn có mấy người?');
		expect(q('[data-rec]')).not.toBeNull();
		expect(holdButton().textContent?.trim()).toBe(m.lesson_speak_hold());
		expect(holdButton().className).toContain('bg-lantern-red');
	});

	it('Given_Retell_Then_TextAndRetellLine', async () => {
		mountFlow();
		await toRetell();
		const prompt = q('[data-part="prompt"]')!;
		expect(prompt.querySelector('[lang="zh"]')!.textContent).toBe(
			'我叫王丽，我是老师。我有一个女儿，她五岁。'
		);
		expect(prompt.textContent).toContain(m.chy58s2_retell());
		expect(qa('[data-part="point"]')).toHaveLength(0);
		expect(text()).not.toContain('女儿五岁');
	});

	it('Given_Hold1s_Then_GradeOnceWavLevelPrompt', async () => {
		mountFlow();
		await hold(1_000);
		expect(grade).toHaveBeenCalledTimes(1);
		const input = grade.mock.calls[0][0];
		expect(input.level).toBe(1);
		expect(input.prompt).toBe('h1-family');
		expect(input.audio).toBeInstanceOf(Blob);
		expect(input.audio.type).toBe('audio/wav');
		expect(tracks[0].stop).toHaveBeenCalled();
	});

	it('Given_Hold500ms_Then_ShortNoCall', async () => {
		mountFlow();
		await hold(500);
		expect(grade).not.toHaveBeenCalled();
		expect(text()).toContain(m.lesson_speak_short());
		expect(holdButton().hasAttribute('disabled')).toBe(false);
	});

	it('Given_Live_Then_BarsTimerReleaseLabel', async () => {
		mountFlow();
		holdButton().dispatchEvent(new Event('pointerdown', { bubbles: true }));
		await settle();
		await vi.advanceTimersByTimeAsync(2_100);
		flushSync();
		expect(qa('[data-rec] [data-bar]')).toHaveLength(28);
		expect(q('[data-timer]')!.textContent).toBe('0:02');
		expect(holdButton().textContent?.trim()).toBe(m.lesson_speak_release());
	});

	it('Given_Hold31s_Then_AutoReleaseOnce', async () => {
		const resolve = pending();
		mountFlow();
		holdButton().dispatchEvent(new Event('pointerdown', { bubbles: true }));
		await settle();
		await vi.advanceTimersByTimeAsync(31_000);
		flushSync();
		holdButton().dispatchEvent(new Event('pointerup', { bubbles: true }));
		await settle();
		expect(grade).toHaveBeenCalledTimes(1);
		resolve({ ok: true, result: RESULT });
		await settle();
		expect(q('[data-part="result"]')).not.toBeNull();
	}, 20_000);

	it('Given_Pending_Then_DangChamHoldDisabled', async () => {
		pending();
		mountFlow();
		await hold(1_000);
		expect(q('[data-rec]')!.textContent).toContain(m.chy57s2_scoring());
		expect(holdButton().hasAttribute('disabled')).toBe(true);
		await hold(1_000);
		expect(grade).toHaveBeenCalledTimes(1);
		expect(getUserMedia).toHaveBeenCalledTimes(1);
	});

	it('Given_Result_Then_TranscriptScoresLabelFourCriteria', async () => {
		mountFlow();
		await hold(1_000);
		const result = q('[data-part="result"]')!;
		const transcript = result.querySelector('[data-part="transcript"]')!;
		expect(transcript.getAttribute('lang')).toBe('zh');
		expect(transcript.textContent).toBe('我家有三口人。');
		expect(qa('[data-part="speech-score"]').map((e) => e.textContent?.trim())).toEqual([
			'Phát âm 99',
			'Lưu loát 99'
		]);
		expect(q('[data-part="label"]')!.textContent).toBe('điểm ước tính');
		const rows = qa('[data-part="criterion"]');
		expect(rows).toHaveLength(4);
		expect(rows.map((r) => r.querySelector('[data-part="name"]')!.textContent)).toEqual([
			'Đúng đề',
			'Ngữ pháp',
			'Từ vựng HSK 1',
			'Độ dài'
		]);
		expect(rows[0].textContent).toContain('90/100');
		expect(rows[3].textContent).toContain('Hơi ngắn, nói thêm một câu.');
		expect(result.textContent).toContain('Bạn nói rõ, thử nói dài hơn.');
		expect(qa('[data-part="point"]')).toHaveLength(0);
		expect(q('[data-rec]')).toBeNull();
	});

	it('Given_Result_Then_OneRedActionDeTiep', async () => {
		mountFlow();
		await hold(1_000);
		const red = qa('button').filter((b) => b.className.includes('bg-lantern-red'));
		expect(red.map((b) => b.textContent?.trim())).toEqual([m.chy58s2_next()]);
		expect(buttonNamed(m.chy58s2_again())).toBeDefined();
	});

	it('Given_RetellResult_Then_PointsHitMiss', async () => {
		mountFlow();
		await toRetell();
		grade.mockImplementation(async () => ({ ok: true, result: RETELL }));
		await hold(1_000);
		expect(grade.mock.calls[1][0].prompt).toBe('h1-retell');
		const points = qa('[data-part="point"]');
		expect(points.map((p) => [p.textContent?.trim(), p.dataset.hit])).toEqual([
			['王丽', 'true'],
			['是老师', 'true'],
			['女儿五岁', 'false']
		]);
		expect(points[0].querySelector('[data-check]')).not.toBeNull();
		expect(points[2].querySelector('[data-check]')).toBeNull();
		expect(points[2].className).toContain('border-dashed');
	});

	it('Given_Next_Then_WrapsToFirst', async () => {
		mountFlow();
		await toRetell();
		await hold(1_000);
		buttonNamed(m.chy58s2_next())!.click();
		flushSync();
		expect(q('[data-part="prompt"] [lang="zh"]')!.textContent).toBe('你家有几口人？');
		expect(q('[data-part="result"]')).toBeNull();
	});

	it('Given_Again_Then_SamePrompt', async () => {
		mountFlow();
		await hold(1_000);
		buttonNamed(m.chy58s2_again())!.click();
		flushSync();
		expect(q('[data-part="prompt"] [lang="zh"]')!.textContent).toBe('你家有几口人？');
		expect(q('[data-part="result"]')).toBeNull();
		expect(holdButton().textContent?.trim()).toBe(m.lesson_speak_hold());
		await hold(1_000);
		expect(grade.mock.calls[1][0].prompt).toBe('h1-family');
	});

	it.each([
		['Limit', 'limit', () => m.chy58s1_limit()],
		['Unheard', 'unheard', () => m.chy57s2_unheard()],
		['Failed', 'failed', () => m.chy57s2_failed()]
	] as const)('Given_%s_Then_CopyAndHoldAgain', async (_, reason, copy) => {
		grade.mockImplementation(async () => ({ ok: false, reason }));
		mountFlow();
		await hold(1_000);
		expect(q('[role="alert"]')!.textContent?.trim()).toBe(copy());
		expect(q('[data-part="prompt"] [lang="zh"]')!.textContent).toBe('你家有几口人？');
		expect(holdButton().hasAttribute('disabled')).toBe(false);
		grade.mockImplementation(async () => ({ ok: true, result: RESULT }));
		await hold(1_000);
		expect(grade).toHaveBeenCalledTimes(2);
		expect(q('[data-part="result"]')).not.toBeNull();
	});

	it('Given_40s_Then_FailedLateIgnored', async () => {
		const resolve = pending();
		mountFlow();
		await hold(1_000);
		await vi.advanceTimersByTimeAsync(39_000);
		flushSync();
		expect(q('[role="alert"]')).toBeNull();
		await vi.advanceTimersByTimeAsync(1_100);
		flushSync();
		expect(q('[role="alert"]')!.textContent?.trim()).toBe(m.chy57s2_failed());
		resolve({ ok: true, result: RESULT });
		await settle();
		expect(q('[data-part="result"]')).toBeNull();
		expect(q('[role="alert"]')).not.toBeNull();
	});

	it('Given_MicDenied_Then_BlockedNoCall', async () => {
		getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
		mountFlow();
		await hold(1_000);
		expect(text()).toContain(m.chy58s2_blocked());
		expect(grade).not.toHaveBeenCalled();
		expect(holdButton().hasAttribute('disabled')).toBe(false);
	});

	it('Given_UnmountPending_Then_NoRender', async () => {
		const resolve = pending();
		mountFlow();
		await hold(1_000);
		const node = target!;
		unmount(app as never);
		app = undefined;
		resolve({ ok: true, result: RESULT });
		await settle();
		expect(node.querySelector('[data-part="result"]')).toBeNull();
	});
});

const persistSpies = () => {
	const setItem = vi.spyOn(Storage.prototype, 'setItem');
	const idb = vi.fn();
	vi.stubGlobal('indexedDB', { open: idb });
	const cacheOpen = vi.fn();
	vi.stubGlobal('caches', { open: cacheOpen });
	const objectUrl = vi.fn(() => 'blob:x');
	Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: objectUrl });
	return () => [setItem, idb, cacheOpen, objectUrl].map((spy) => spy.mock.calls.length);
};

describe('NoiFlow recording is never kept', () => {
	it('Given_Success_Then_NoStorageIdbCacheObjectUrl', async () => {
		const persisted = persistSpies();
		mountFlow();
		await hold(3_000);
		expect(grade).toHaveBeenCalledTimes(1);
		expect(q('[data-part="result"]')).not.toBeNull();
		expect(persisted()).toEqual([0, 0, 0, 0]);
	});

	it('Given_Error_Then_NoStorageIdbCacheObjectUrl', async () => {
		grade.mockImplementation(async () => ({ ok: false, reason: 'failed' }));
		const persisted = persistSpies();
		mountFlow();
		await hold(3_000);
		expect(grade).toHaveBeenCalledTimes(1);
		expect(persisted()).toEqual([0, 0, 0, 0]);
	});
});
