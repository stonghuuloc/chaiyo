import { m } from '#lib/paraglide/messages.js';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { BARS } from '../../speak/hold';
import {
	fakeScorer,
	ScoreFailed,
	type Score,
	type Scorer,
	type ScoreRef
} from '../../speak/scorer';
import type { Answer, Cta } from '../types';
import Speak, { type Step } from './Speak.svelte';

const scoring = vi.hoisted(() => ({ impl: undefined as unknown as Scorer }));

vi.mock('../../speak/live', () => ({
	liveScorer: { score: (audio: Blob, ref: ScoreRef) => scoring.impl.score(audio, ref) }
}));

vi.mock('../../speak/wav', () => ({
	toWav: vi.fn(async () => new Blob(['w'], { type: 'audio/wav' }))
}));

const bukeqi: Score = {
	syllables: [
		{ hanzi: '不', syl: 'bú', ok: true },
		{ hanzi: '客', syl: 'kè', ok: true },
		{ hanzi: '气', syl: 'qi', ok: false }
	],
	score: 74
};

let scorer: ReturnType<typeof fakeScorer>;

const useScorer = (outcome: Score | Error) => {
	scorer = fakeScorer(outcome);
	scoring.impl = scorer;
	return scorer;
};

const pendingScorer = () => {
	const calls: { audio: Blob; ref: ScoreRef }[] = [];
	const { promise, resolve, reject } = Promise.withResolvers<Score>();
	scoring.impl = {
		score: (audio, ref) => {
			calls.push({ audio, ref });
			return promise;
		}
	};
	return { calls, resolve, reject };
};

const step: Step = {
	kind: 'speak',
	id: 'q-h1-01-s01',
	ask: 'Nói · đọc to',
	title: 'Đọc to câu này',
	hanzi: '不客气。',
	pinyin: 'bú kèqi',
	meaning: 'Không có gì.'
};

class FakeContext {
	close = vi.fn(async () => {});
	constructor() {
		contexts.push(this);
	}
	analyser = {
		fftSize: 1024,
		getByteTimeDomainData: (buf: Uint8Array) => {
			buf.fill(255);
		}
	};
	createAnalyser() {
		return this.analyser;
	}
	createMediaStreamSource() {
		return { connect: () => {} };
	}
}

class FakeRecorder {
	static made: FakeRecorder[] = [];
	static hang = false;
	state: 'inactive' | 'recording' = 'inactive';
	mimeType = 'audio/webm';
	ondataavailable: ((e: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	constructor() {
		FakeRecorder.made.push(this);
	}
	start() {
		this.state = 'recording';
	}
	stop() {
		this.state = 'inactive';
		if (FakeRecorder.hang) return;
		this.ondataavailable?.({ data: new Blob(['pcm']) });
		this.onstop?.();
	}
}

let tracks: { stop: Mock }[] = [];
let contexts: FakeContext[] = [];

const fakeStream = () => {
	const track = { stop: vi.fn() };
	tracks.push(track);
	return { getTracks: () => [track] };
};

const setMic = (value: unknown) =>
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;
let cta: Cta | undefined;
let calls: (Answer | undefined)[] = [];

const mountSpeak = (s: Step = step) => {
	if (app) unmount(app as never);
	target?.remove();
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Speak, {
		target,
		props: {
			step: s,
			mode: 'feedback',
			last: false,
			cta: (c: Cta) => (cta = c),
			next: (a?: Answer) => calls.push(a)
		}
	}) as Record<string, unknown>;
	flushSync();
};

const settle = async () => {
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
};

const press = async () => {
	cta!.hold!.onpress();
	await settle();
};

const release = async () => {
	cta!.hold!.onrelease();
	await settle();
};

const text = () => target!.textContent ?? '';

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
	vi.stubGlobal('AudioContext', FakeContext as unknown as typeof globalThis.AudioContext);
	vi.stubGlobal('MediaRecorder', FakeRecorder);
	FakeRecorder.made = [];
	FakeRecorder.hang = false;
	useScorer(bukeqi);
	tracks = [];
	contexts = [];
	cta = undefined;
	calls = [];
	setMic({ getUserMedia: vi.fn(async () => fakeStream()) });
	mountSpeak();
});

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = undefined;
	app = undefined;
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('Speak', () => {
	it('Given_Idle_When_Mounted_Then_HoldCtaAndIdleCopy', () => {
		// Assert
		expect(cta!.label).toBe(m.lesson_speak_hold());
		expect(typeof cta!.hold?.onpress).toBe('function');
		expect(text()).toContain(m.lesson_speak_idle());
	});

	it('Given_MicOn_When_Held3s_Then_28BarsTimer0_03AndReleaseLabel', async () => {
		// Act
		await press();
		await vi.advanceTimersByTimeAsync(3_100);
		flushSync();

		// Assert
		expect(target!.querySelectorAll('[data-bar]')).toHaveLength(BARS);
		expect(target!.querySelector('[data-timer]')!.textContent).toBe('0:03');
		expect(cta!.label).toBe(m.lesson_speak_release());
		expect(text()).toContain(m.lesson_speak_listening());
		expect(
			[...target!.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => b.style.height)
		).toContain('61px');
	});

	it('Given_Held3s_When_Release_Then_ContinueAndNextWithNoArg', async () => {
		// Arrange
		await press();
		await vi.advanceTimersByTimeAsync(3_100);
		flushSync();

		// Act
		await release();
		cta!.onclick();

		// Assert
		expect(cta!.label).toBe(m.lesson_continue());
		expect(cta!.caret).toBe(true);
		expect(calls).toHaveLength(1);
		expect(calls[0]).toBeUndefined();
	});

	it('Given_Held500ms_When_Release_Then_TooShortAndHoldAgain', async () => {
		// Arrange
		await press();
		await vi.advanceTimersByTimeAsync(500);
		flushSync();

		// Act
		await release();

		// Assert
		expect(text()).toContain(m.lesson_speak_short());
		expect(cta!.label).toBe(m.lesson_speak_hold());
		expect(calls).toHaveLength(0);
	});

	it('Given_ReleaseBeforeMicOn_When_Resolved_Then_TooShortAndTracksStopped', async () => {
		// Arrange
		const { promise, resolve } = Promise.withResolvers<unknown>();
		const stream = fakeStream();
		setMic({ getUserMedia: vi.fn(() => promise) });
		cta!.hold!.onpress();
		flushSync();
		expect(text()).toContain(m.lesson_speak_opening());

		// Act
		await release();
		resolve(stream);
		await settle();

		// Assert
		expect(text()).toContain(m.lesson_speak_short());
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
	});

	it('Given_Release_When_Done_Then_EveryTrackStoppedAndContextClosed', async () => {
		// Arrange
		await press();
		await vi.advanceTimersByTimeAsync(3_100);
		flushSync();

		// Act
		await release();

		// Assert
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
		expect(contexts[0].close).toHaveBeenCalledTimes(1);
	});

	it('Given_LiveHold_When_Unmount_Then_TracksStoppedAndContextClosed', async () => {
		// Arrange
		await press();
		await vi.advanceTimersByTimeAsync(1_000);
		flushSync();

		// Act
		unmount(app as never);
		app = undefined;

		// Assert
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
		expect(contexts[0].close).toHaveBeenCalledTimes(1);
	});

	it('Given_Opening_When_UnmountThenResolve_Then_TracksStopped', async () => {
		// Arrange
		const { promise, resolve } = Promise.withResolvers<unknown>();
		const stream = fakeStream();
		setMic({ getUserMedia: vi.fn(() => promise) });
		cta!.hold!.onpress();
		flushSync();

		// Act
		unmount(app as never);
		app = undefined;
		resolve(stream);
		await settle();

		// Assert
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
	});

	it('Given_AudioContextThrows_When_Press_Then_TracksStoppedAndBlocked', async () => {
		// Arrange
		vi.stubGlobal(
			'AudioContext',
			class {
				constructor() {
					throw new Error('no audio');
				}
			}
		);

		// Act
		await press();

		// Assert
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
		expect(text()).toContain(m.lesson_speak_blocked());
		expect(cta!.label).toBe(m.lesson_speak_skip());
	});

	it('Given_NoPress_When_Release_Then_IdleCopyUnchanged', () => {
		// Act
		cta!.hold!.onrelease();
		flushSync();

		// Assert
		expect(text()).toContain(m.lesson_speak_idle());
		expect(text()).not.toContain(m.lesson_speak_short());
		expect(cta!.label).toBe(m.lesson_speak_hold());
	});

	it('Given_NotAllowedError_When_Press_Then_BlockedCopyAndSkip', async () => {
		// Arrange
		setMic({
			getUserMedia: vi.fn(async () => {
				throw new DOMException('denied', 'NotAllowedError');
			})
		});

		// Act
		await press();

		// Assert
		expect(text()).toContain(m.lesson_speak_blocked());
		expect(cta!.label).toBe(m.lesson_speak_skip());
	});

	it('Given_NoMediaDevices_When_Press_Then_BlockedCopyAndSkip', async () => {
		// Arrange
		setMic(undefined);

		// Act
		await press();

		// Assert
		expect(text()).toContain(m.lesson_speak_blocked());
		expect(cta!.label).toBe(m.lesson_speak_skip());
	});

	it('Given_Blocked_When_Skip_Then_NextWithNoArg', async () => {
		// Arrange
		setMic(undefined);
		await press();

		// Act
		cta!.onclick();

		// Assert
		expect(calls).toHaveLength(1);
		expect(calls[0]).toBeUndefined();
	});

	it('Given_StepWithoutHanzi_When_Mounted_Then_NoSentenceCard', () => {
		// Act
		mountSpeak({
			kind: 'speak',
			id: 'q-h1-01-s02',
			ask: 'Nói · trả lời',
			title: 'Bạn khoẻ không?'
		});

		// Assert
		expect(target!.querySelector('.font-hanzi')).toBeNull();
		expect(text()).not.toContain(step.pinyin!);
	});

	it('Given_HanziOnly_When_Mounted_Then_NoPinyinNoMeaning', () => {
		// Act
		mountSpeak({ ...step, pinyin: undefined, meaning: undefined });

		// Assert
		expect(target!.querySelector('.font-hanzi')!.textContent).toBe(step.hanzi);
		expect(text()).not.toContain(step.pinyin!);
		expect(text()).not.toContain(step.meaning!);
	});

	it('Given_Live_When_PressAgain_Then_MicOpenedOnce', async () => {
		// Arrange
		const getUserMedia = vi.fn(async () => fakeStream());
		setMic({ getUserMedia });
		const hold = cta!.hold!;
		await press();

		// Act
		hold.onpress();
		await settle();

		// Assert
		expect(getUserMedia).toHaveBeenCalledTimes(1);
		expect(cta!.label).toBe(m.lesson_speak_release());
	});

	it('Given_StaleOpenResolvesDuringNewPress_When_Released_Then_NoHotMic', async () => {
		// Arrange
		const opens: ((v: unknown) => void)[] = [];
		const stops: Mock[] = [];
		setMic({
			getUserMedia: vi.fn(
				() =>
					new Promise((resolve) => {
						opens.push(resolve);
					})
			)
		});
		const hold = cta!.hold!;
		const stream = () => {
			const stop = vi.fn();
			stops.push(stop);
			return { getTracks: () => [{ stop }] };
		};

		// Act
		hold.onpress();
		hold.onrelease();
		hold.onpress();
		opens[0](stream());
		await settle();
		hold.onrelease();
		opens[1](stream());
		await settle();

		// Assert
		expect(stops.map((s) => s.mock.calls.length)).toEqual([1, 1]);
		expect(cta!.label).not.toBe(m.lesson_speak_release());
		expect(target!.querySelector('[data-timer]')).toBeNull();
	});
});

const recordFor = async (ms: number) => {
	await press();
	await vi.advanceTimersByTimeAsync(ms);
	flushSync();
	await release();
};

const tiles = () => [...target!.querySelectorAll<HTMLElement>('[data-tile]')];

describe('Speak score result', () => {
	it('Given_Scored2of3_When_Done_Then_TilesWeakChecksCount74Note', async () => {
		// Act
		await recordFor(3_100);

		// Assert
		const t = tiles();
		expect(t.map((x) => x.querySelector('[data-syl]')!.textContent!.trim())).toEqual([
			'不 bú',
			'客 kè',
			'气 qi'
		]);
		expect(t.map((x) => x.hasAttribute('data-weak'))).toEqual([false, false, true]);
		expect(t.map((x) => x.querySelectorAll('[data-check]').length)).toEqual([1, 1, 0]);
		expect(target!.querySelector('[data-count]')!.textContent!.trim()).toBe(
			'Đúng 2/3 âm · 74 điểm ước tính'
		);
		expect(target!.querySelector('[data-count] b')!.textContent).toBe('Đúng 2/3 âm');
		expect(target!.querySelector('[data-note]')!.textContent!.trim()).toBe(
			'Máy chấm, chưa hiệu chỉnh'
		);
		expect(text()).not.toMatch(/Kết quả mẫu|chưa chấm thật|đủ để qua/);
		expect(scorer.calls).toHaveLength(1);
		expect(scorer.calls[0].ref).toEqual({ hanzi: '不客气。', pinyin: 'bú kèqi' });
		expect(scorer.calls[0].audio.type).toBe('audio/wav');
	});

	it('Given_ScorerPending_When_Released_Then_DangChamNoTilesCtaDisabled', async () => {
		// Arrange
		pendingScorer();

		// Act
		await recordFor(3_100);

		// Assert
		expect(text()).toContain('Đang chấm…');
		expect(tiles()).toHaveLength(0);
		expect(cta!.label).toBe(m.lesson_speak_hold());
		expect(cta!.disabled).toBe(true);
		expect(cta!.hold).toBeUndefined();
	});

	it('Given_Done_When_Cta_Then_HintEmpty', async () => {
		// Act
		await recordFor(3_100);

		// Assert
		expect(cta!.label).toBe(m.lesson_continue());
		expect(cta!.caret).toBe(true);
		expect(cta!.hint).toBe('');
	});

	it('Given_RubricOnly_When_Done_Then_NoScorerNoTiles', async () => {
		// Arrange
		mountSpeak({ kind: 'speak', id: 'q-x', ask: 'Nói', title: 'Bạn khoẻ không?' });

		// Act
		await recordFor(3_100);

		// Assert
		expect(scorer.calls).toHaveLength(0);
		expect(FakeRecorder.made).toHaveLength(0);
		expect(tiles()).toHaveLength(0);
		expect(target!.querySelector('[data-count]')).toBeNull();
		expect(target!.querySelector('[data-note]')).toBeNull();
		expect(cta!.hint).toBe('');
	});

	it('Given_Misaligned_When_Done_Then_NoScorerNoTiles', async () => {
		// Arrange
		mountSpeak({ ...step, hanzi: '你好', pinyin: 'nǐ' });

		// Act
		await recordFor(3_100);

		// Assert
		expect(scorer.calls).toHaveLength(0);
		expect(tiles()).toHaveLength(0);
		expect(target!.querySelector('[data-note]')).toBeNull();
	});

	it('Given_Held500ms_When_Release_Then_NoTilesEmptyHint', async () => {
		// Act
		await recordFor(500);

		// Assert
		expect(tiles()).toHaveLength(0);
		expect(target!.querySelector('[data-note]')).toBeNull();
		expect(cta!.hint).toBe('');
	});

	it('Given_Live_When_Holding_Then_NoTilesEmptyHint', async () => {
		// Act
		await press();
		await vi.advanceTimersByTimeAsync(1_000);
		flushSync();

		// Assert
		expect(tiles()).toHaveLength(0);
		expect(cta!.hint).toBe('');
	});

	it('Given_Blocked_When_Press_Then_NoNote', async () => {
		// Arrange
		setMic(undefined);

		// Act
		await press();

		// Assert
		expect(target!.querySelector('[data-note]')).toBeNull();
		expect(cta!.hint).toBeUndefined();
	});
});

const skip = () => target!.querySelector<HTMLButtonElement>('[data-skip]');

describe('Speak scoring failure', () => {
	it('Given_Scorer502_When_Released_Then_FailedCopyHoldCtaSkipPill', async () => {
		// Arrange
		useScorer(new ScoreFailed(502));

		// Act
		await recordFor(3_100);

		// Assert
		expect(text()).toContain('Chưa chấm được. Giữ nút để nói lại.');
		expect(cta!.label).toBe(m.lesson_speak_hold());
		expect(cta!.disabled).toBeFalsy();
		expect(typeof cta!.hold?.onpress).toBe('function');
		expect(skip()!.textContent!.trim()).toBe(m.lesson_speak_skip());
		expect(tiles()).toHaveLength(0);
	});

	it('Given_Scorer422_When_Released_Then_UnheardCopy', async () => {
		// Arrange
		useScorer(new ScoreFailed(422));

		// Act
		await recordFor(3_100);

		// Assert
		expect(text()).toContain('Chưa nghe rõ. Giữ nút và nói to hơn.');
		expect(text()).not.toContain('Chưa chấm được');
	});

	it('Given_Failed_When_Skip_Then_NextOnceNoArg', async () => {
		// Arrange
		useScorer(new ScoreFailed(502));
		await recordFor(3_100);

		// Act
		skip()!.click();

		// Assert
		expect(calls).toHaveLength(1);
		expect(calls[0]).toBeUndefined();
	});

	it('Given_ScorerHangs15s_When_Waiting_Then_FailedCopyAndSkip', async () => {
		// Arrange
		const pending = pendingScorer();
		await recordFor(3_100);

		// Act
		await vi.advanceTimersByTimeAsync(14_999);
		flushSync();
		expect(text()).toContain('Đang chấm…');
		await vi.advanceTimersByTimeAsync(1);
		flushSync();
		pending.resolve(bukeqi);
		await settle();

		// Assert
		expect(text()).toContain('Chưa chấm được. Giữ nút để nói lại.');
		expect(skip()).not.toBeNull();
		expect(tiles()).toHaveLength(0);
	});

	it('Given_StopHangs15s_When_Waiting_Then_FailedCopyAndSkipNoScorerCall', async () => {
		// Arrange
		FakeRecorder.hang = true;
		await recordFor(3_100);

		// Act
		await vi.advanceTimersByTimeAsync(15_000);
		flushSync();

		// Assert
		expect(text()).toContain('Chưa chấm được. Giữ nút để nói lại.');
		expect(skip()).not.toBeNull();
		expect(scorer.calls).toHaveLength(0);
	});

	it('Given_RecorderInactive_When_Released_Then_FailedNoScorerCall', async () => {
		// Arrange
		await press();
		await vi.advanceTimersByTimeAsync(3_100);
		flushSync();
		FakeRecorder.made[0].state = 'inactive';

		// Act
		await release();

		// Assert
		expect(text()).toContain('Chưa chấm được. Giữ nút để nói lại.');
		expect(scorer.calls).toHaveLength(0);
	});

	it('Given_Failed_When_HoldAgain_Then_NewBlobScoredAndTilesShown', async () => {
		// Arrange
		const calls: { audio: Blob; ref: ScoreRef }[] = [];
		const outcomes: (Score | Error)[] = [new ScoreFailed(502), bukeqi];
		scoring.impl = {
			score: async (audio, ref) => {
				calls.push({ audio, ref });
				const o = outcomes.shift()!;
				if (o instanceof Error) throw o;
				return o;
			}
		};
		await recordFor(3_100);
		expect(skip()).not.toBeNull();

		// Act
		await recordFor(3_100);

		// Assert
		expect(calls).toHaveLength(2);
		expect(calls[1].audio).not.toBe(calls[0].audio);
		expect(FakeRecorder.made).toHaveLength(2);
		expect(tiles()).toHaveLength(3);
		expect(skip()).toBeNull();
	});

	it('Given_ScoringPending_When_UnmountThenResolve_Then_NoRenderNoNext', async () => {
		// Arrange
		const pending = pendingScorer();
		await recordFor(3_100);
		const host = target!;

		// Act
		unmount(app as never);
		app = undefined;
		pending.resolve(bukeqi);
		await settle();

		// Assert
		expect(host.querySelectorAll('[data-tile]')).toHaveLength(0);
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
		expect(calls).toHaveLength(0);
	});

	it('Given_NotAllowed_When_Press_Then_BlockedAndNoScorerCall', async () => {
		// Arrange
		setMic({
			getUserMedia: vi.fn(async () => {
				throw new DOMException('denied', 'NotAllowedError');
			})
		});
		const hold = cta!.hold!;

		// Act
		await press();
		await vi.advanceTimersByTimeAsync(3_100);
		hold.onrelease();
		await settle();

		// Assert
		expect(text()).toContain(m.lesson_speak_blocked());
		expect(cta!.label).toBe(m.lesson_speak_skip());
		expect(scorer.calls).toHaveLength(0);
		expect(FakeRecorder.made).toHaveLength(0);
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

describe('Speak recording is never kept', () => {
	it('Given_FullHold_When_Scored_Then_OneScorerCallWavBlobNoStorageIdbCacheUrl', async () => {
		// Arrange
		const persisted = persistSpies();

		// Act
		await recordFor(3_100);

		// Assert
		expect(scorer.calls).toHaveLength(1);
		expect(scorer.calls[0].audio).toBeInstanceOf(Blob);
		expect(scorer.calls[0].audio.type).toBe('audio/wav');
		expect(persisted()).toEqual([0, 0, 0, 0]);
		expect(tiles()).toHaveLength(3);
	});

	it('Given_ScorerError_When_Scored_Then_NoPersist', async () => {
		// Arrange
		useScorer(new ScoreFailed(502));
		const persisted = persistSpies();

		// Act
		await recordFor(3_100);

		// Assert
		expect(scorer.calls).toHaveLength(1);
		expect(persisted()).toEqual([0, 0, 0, 0]);
		expect(skip()).not.toBeNull();
	});

	it('Given_Held500ms_When_Release_Then_NoScorerCall', async () => {
		// Act
		await recordFor(500);

		// Assert
		expect(scorer.calls).toHaveLength(0);
		expect(text()).toContain(m.lesson_speak_short());
	});

	it('Given_Held31s_When_Holding_Then_AutoReleaseScoredOnce', async () => {
		// Arrange
		const hold = cta!.hold!;
		await press();

		// Act
		await vi.advanceTimersByTimeAsync(31_000);
		flushSync();
		const before = tiles().length;
		hold.onrelease();
		await settle();

		// Assert
		expect(before).toBe(3);
		expect(scorer.calls).toHaveLength(1);
		expect(target!.querySelector('[data-timer]')!.textContent).toBe('0:30');
		expect(tracks[0].stop).toHaveBeenCalledTimes(1);
	}, 20_000);
});

const f01: Step = {
	kind: 'speak',
	id: 'q-h1-01-f01',
	ask: 'Nói · trả lời',
	title: 'Bạn làm đổ trà của bạn mình. Nói gì?',
	answer: { hanzi: '对不起！', pinyin: 'duìbuqǐ', meaning: 'Xin lỗi!' },
	rubric: ['Nói 对不起 (xin lỗi) bằng một câu ngắn']
};

const rubricOnly: Step = {
	kind: 'speak',
	id: 'q-h1-02-f01',
	ask: 'Nói · trả lời',
	title: 'Giới thiệu tên của bạn.',
	rubric: ['Nói 我叫 + tên của mình']
};

const reveal = () => target!.querySelector('[data-reveal]');
const pending = () => target!.querySelector('[data-pending]');

const duibuqi: Score = {
	syllables: [
		{ hanzi: '对', syl: 'duì', ok: true },
		{ hanzi: '不', syl: 'bu', ok: true },
		{ hanzi: '起', syl: 'qǐ', ok: false }
	],
	score: 68
};

describe('Speak free-answer reveal when scoring fails', () => {
	beforeEach(() => {
		useScorer(new ScoreFailed(502));
		mountSpeak(f01);
	});

	it('Given_FreeAnswerScorer502_When_Released_Then_Reveal', async () => {
		// Act
		await recordFor(3_100);

		// Assert
		expect(reveal()!.textContent).toContain('对不起！');
		expect(reveal()!.textContent).toContain('duìbuqǐ · Xin lỗi!');
	});
});

describe('Speak free-answer reveal', () => {
	beforeEach(() => {
		useScorer(duibuqi);
		mountSpeak(f01);
	});

	it('Given_FreeAnswer_When_Released_Then_RefIsAnswerDuibuqi', async () => {
		// Act
		await recordFor(3_100);

		// Assert
		expect(scorer.calls.map((c) => c.ref)).toEqual([{ hanzi: '对不起！', pinyin: 'duìbuqǐ' }]);
	});

	it('Given_FreeAnswerIdle_When_Mounted_Then_NoRevealPendingLine', () => {
		// Assert
		expect(reveal()).toBeNull();
		expect(pending()!.textContent).toBe('Đáp án sẽ hiện sau khi bạn nói.');
		expect(text()).not.toContain('对不起');
	});

	it('Given_FreeAnswerOpening_When_MicPending_Then_NoReveal', () => {
		// Arrange
		setMic({ getUserMedia: vi.fn(() => new Promise(() => {})) });

		// Act
		cta!.hold!.onpress();
		flushSync();

		// Assert
		expect(text()).toContain(m.lesson_speak_opening());
		expect(reveal()).toBeNull();
		expect(pending()).not.toBeNull();
	});

	it('Given_FreeAnswerLive_When_Holding_Then_NoReveal', async () => {
		// Act
		await press();
		await vi.advanceTimersByTimeAsync(1_000);
		flushSync();

		// Assert
		expect(cta!.label).toBe(m.lesson_speak_release());
		expect(reveal()).toBeNull();
		expect(pending()).not.toBeNull();
	});

	it('Given_FreeAnswerHeld500ms_When_Release_Then_NoReveal', async () => {
		// Act
		await recordFor(500);

		// Assert
		expect(text()).toContain(m.lesson_speak_short());
		expect(reveal()).toBeNull();
		expect(pending()).not.toBeNull();
	});

	it('Given_FreeAnswerHeld3s_When_Release_Then_RevealDuibuqiXinLoi', async () => {
		// Act
		await recordFor(3_100);

		// Assert
		const r = reveal()!;
		expect(r.textContent).toContain('Có thể nói');
		expect(r.textContent).toContain('对不起！');
		expect(r.textContent).toContain('duìbuqǐ · Xin lỗi!');
		expect(pending()).toBeNull();
		expect(tiles().map((t) => t.querySelector('[data-syl]')!.textContent!.trim())).toEqual([
			'对 duì',
			'不 bu',
			'起 qǐ'
		]);
		expect(target!.querySelector('[data-count]')!.textContent!.trim()).toBe(
			'Đúng 2/3 âm · 68 điểm ước tính'
		);
	});

	it('Given_FreeAnswerNotAllowed_When_Press_Then_BlockedCopyAndReveal', async () => {
		// Arrange
		setMic({
			getUserMedia: vi.fn(async () => {
				throw new DOMException('denied', 'NotAllowedError');
			})
		});

		// Act
		await press();

		// Assert
		expect(text()).toContain(m.lesson_speak_blocked());
		expect(cta!.label).toBe(m.lesson_speak_skip());
		expect(reveal()!.textContent).toContain('对不起！');
		expect(calls).toHaveLength(0);
	});

	it('Given_RubricOnlyStep_When_Done_Then_RevealRubricNoTiles', async () => {
		// Arrange
		mountSpeak(rubricOnly);

		// Act
		await recordFor(3_100);

		// Assert
		expect(reveal()!.textContent).toContain('Có thể nói');
		expect(reveal()!.textContent).toContain('Nói 我叫 + tên của mình');
		expect(tiles()).toHaveLength(0);
		expect(scorer.calls).toHaveLength(0);
	});

	it('Given_ReadAloudStep_When_Done_Then_NoRevealBlock', async () => {
		// Arrange
		mountSpeak(step);

		// Act
		await recordFor(3_100);

		// Assert
		expect(reveal()).toBeNull();
		expect(pending()).toBeNull();
	});
});

const toned = (
	tones: ([number, number | null, boolean | null] | undefined)[],
	base: Score = bukeqi
): Score => ({
	...base,
	syllables: base.syllables.map((s, i) => {
		const t = tones[i];
		return t ? { ...s, tone: { expected: t[0], heard: t[1], match: t[2] } as never } : s;
	})
});
const toneLines = () =>
	[...target!.querySelectorAll('[data-tone]')].map((p) => p.textContent!.trim());

describe('Speak tone lines', () => {
	const doneWith = async (outcome: Score, s: Step = step) => {
		useScorer(outcome);
		mountSpeak(s);
		await recordFor(3_100);
	};

	it('Given_XiMismatch_When_Done_Then_OneToneLineNamesBothTones', async () => {
		// Arrange
		const meiguanxi: Score = {
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true, tone: { expected: 2, heard: 2, match: true } },
				{ hanzi: '关', syl: 'guān', ok: true, tone: { expected: 1, heard: 1, match: true } },
				{ hanzi: '系', syl: 'xi', ok: true, tone: { expected: 5, heard: 4, match: false } }
			],
			score: 100
		};

		// Act
		await doneWith(meiguanxi, { ...step, hanzi: '没关系。', pinyin: 'méi guānxi' });

		// Assert
		expect(toneLines()).toEqual(['系 xi: cần thanh nhẹ, nghe ra thanh 4.']);
	});

	it('Given_AllMatch_When_Done_Then_NoToneLine', async () => {
		// Act
		await doneWith(
			toned([
				[2, 2, true],
				[4, 4, true],
				[5, 5, true]
			])
		);

		// Assert
		expect(tiles()).toHaveLength(3);
		expect(toneLines()).toEqual([]);
	});

	it('Given_NoToneField_When_Done_Then_NoToneLine', async () => {
		// Act
		await doneWith(bukeqi);

		// Assert
		expect(tiles()).toHaveLength(3);
		expect(toneLines()).toEqual([]);
	});

	it('Given_HeardNull_When_Done_Then_NoToneLine', async () => {
		// Act
		await doneWith(
			toned([
				[2, null, null],
				[4, null, null],
				[5, null, null]
			])
		);

		// Assert
		expect(tiles()).toHaveLength(3);
		expect(toneLines()).toEqual([]);
	});

	it('Given_RepeatedSyllableBothWrong_When_Done_Then_TwoToneLines', async () => {
		// Arrange
		const nihao: Score = {
			syllables: [
				{ hanzi: '你', syl: 'nǐ', ok: true, tone: { expected: 3, heard: 2, match: true } },
				{ hanzi: '好', syl: 'hǎo', ok: true, tone: { expected: 3, heard: 4, match: false } },
				{ hanzi: '你', syl: 'nǐ', ok: true, tone: { expected: 3, heard: 2, match: true } },
				{ hanzi: '好', syl: 'hǎo', ok: true, tone: { expected: 3, heard: 4, match: false } }
			],
			score: 90
		};

		// Act
		await doneWith(nihao, { ...step, hanzi: '你好，你好。', pinyin: 'nǐ hǎo, nǐ hǎo' });

		// Assert
		expect(tiles()).toHaveLength(4);
		expect(toneLines()).toEqual([
			'好 hǎo: cần thanh 3, nghe ra thanh 4.',
			'好 hǎo: cần thanh 3, nghe ra thanh 4.'
		]);
	});

	it('Given_ToneLine_When_Done_Then_AfterTilesBeforeCount', async () => {
		// Act
		await doneWith(toned([[2, 2, true], [4, 2, false], undefined]));

		// Assert
		const order = [...target!.querySelectorAll('[data-tile], [data-tone], [data-count]')].map(
			(el) =>
				el.hasAttribute('data-tile') ? 'tile' : el.hasAttribute('data-tone') ? 'tone' : 'count'
		);
		expect(order).toEqual(['tile', 'tile', 'tile', 'tone', 'count']);
		expect(toneLines()).toEqual(['客 kè: cần thanh 4, nghe ra thanh 2.']);
	});
});
