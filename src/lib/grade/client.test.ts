import { describe, expect, it, vi } from 'vitest';
import { gradeDoan } from './client';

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
