import { describe, expect, it, vi } from 'vitest';
import { gradeDoan, gradeNoi, type InvokeForm } from './client';

const INPUT = { kind: 'doan', level: 3, prompt: 'weekend', text: '我周末去公园。' } as const;
const RESULT = {
	sentences: [{ text: '我周末去公园。', ok: true, feedback_vi: 'Câu đúng.' }],
	score: 72,
	label: 'điểm ước tính'
};

const httpError = (status: number) =>
	Object.assign(new Error('Edge Function returned a non-2xx status code'), {
		context: new Response('{}', { status })
	});

describe('gradeDoan', () => {
	it('Given_InvokeOk_Then_Result', async () => {
		const invoke = vi.fn(async () => ({ data: RESULT, error: null }));
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: true, result: RESULT });
		expect(invoke).toHaveBeenCalledWith(INPUT);
	});

	it('Given_429_Then_Limit', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: httpError(429) }));
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: false, reason: 'limit' });
	});

	it('Given_500_Then_Failed', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: httpError(500) }));
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: false, reason: 'failed' });
	});

	it('Given_ErrorWithoutContext_Then_Failed', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: new Error('fetch failed') }));
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: false, reason: 'failed' });
	});

	it('Given_Thrown_Then_Failed', async () => {
		const invoke = vi.fn(async () => {
			throw new Error('offline');
		});
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: false, reason: 'failed' });
	});

	it('Given_MalformedData_Then_Failed', async () => {
		const invoke = vi.fn(async () => ({ data: { score: 'high' }, error: null }));
		expect(await gradeDoan(invoke, INPUT)).toEqual({ ok: false, reason: 'failed' });
	});
});

const NOI = {
	transcript: '我家有三口人。',
	pronunciation: 88,
	fluency: 76,
	rubric: {
		task: { score: 90, feedback_vi: 'Đúng đề.' },
		grammar: { score: 80, feedback_vi: 'Ổn.' },
		vocab: { score: 85, feedback_vi: 'Từ HSK 1.' },
		length: { score: 70, feedback_vi: 'Hơi ngắn.' }
	},
	points: [],
	feedback_vi: 'Tốt.',
	label: 'điểm ước tính'
};
const WAV = new Blob(['RIFF'], { type: 'audio/wav' });
const NOI_INPUT = { audio: WAV, level: 1, prompt: 'h1-family' };

describe('gradeNoi', () => {
	it('Given_Noi_Then_FormDataFourFields', async () => {
		const invoke = vi.fn<InvokeForm>(async () => ({ data: NOI, error: null }));
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: true, result: NOI });
		const body = invoke.mock.calls[0][0];
		expect(body).toBeInstanceOf(FormData);
		expect([...body.keys()].sort()).toEqual(['audio', 'kind', 'level', 'prompt']);
		expect(body.get('kind')).toBe('noi');
		expect(body.get('level')).toBe('1');
		expect(body.get('prompt')).toBe('h1-family');
		const audio = body.get('audio') as File;
		expect(audio.name).toBe('noi.wav');
		expect(audio.type).toBe('audio/wav');
	});

	it('Given_429_Then_Limit', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: httpError(429) }));
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: false, reason: 'limit' });
	});

	it('Given_422_Then_Unheard', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: httpError(422) }));
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: false, reason: 'unheard' });
	});

	it('Given_500_Then_Failed', async () => {
		const invoke = vi.fn(async () => ({ data: null, error: httpError(500) }));
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: false, reason: 'failed' });
	});

	it('Given_Thrown_Then_Failed', async () => {
		const invoke = vi.fn(async () => {
			throw new Error('offline');
		});
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: false, reason: 'failed' });
	});

	it('Given_Malformed_Then_Failed', async () => {
		const invoke = vi.fn(async () => ({ data: { ...NOI, label: 'exam' }, error: null }));
		expect(await gradeNoi(invoke, NOI_INPUT)).toEqual({ ok: false, reason: 'failed' });
	});
});
