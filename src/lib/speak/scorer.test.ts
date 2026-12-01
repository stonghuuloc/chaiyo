import { describe, expect, it, vi } from 'vitest';
import { fakeScorer, functionScorer, ScoreFailed, speechSession, type Invoke } from './scorer';

const SCORE = {
	syllables: [
		{ hanzi: '没', syl: 'méi', ok: true },
		{ hanzi: '关', syl: 'guān', ok: true },
		{ hanzi: '系', syl: 'xi', ok: false }
	],
	score: 72
};
const REF = { hanzi: '没关系', pinyin: 'méi guānxi' };
const audio = () => new Blob(['RIFF'], { type: 'audio/wav' });

describe('functionScorer', () => {
	it('Given_Ok_When_Score_Then_PostsThreeFieldsReturnsScore', async () => {
		const invoke = vi.fn<Invoke>(async () => ({ data: SCORE, error: null }));
		expect(await functionScorer(invoke).score(audio(), REF)).toEqual(SCORE);
		const [name, opts] = invoke.mock.calls[0];
		expect(name).toBe('speech');
		const body = opts.body as FormData;
		expect([...body.keys()]).toEqual(['audio', 'hanzi', 'pinyin']);
		expect((body.get('audio') as File).type).toBe('audio/wav');
		expect(body.get('hanzi')).toBe('没关系');
		expect(body.get('pinyin')).toBe('méi guānxi');
	});

	it('Given_502_When_Score_Then_RejectsScoreFailed502', async () => {
		const invoke = vi.fn<Invoke>(async () => ({
			data: null,
			error: { message: 'non-2xx', context: new Response('', { status: 502 }) }
		}));
		const err = await functionScorer(invoke)
			.score(audio(), REF)
			.catch((e: unknown) => e);
		expect(err).toBeInstanceOf(ScoreFailed);
		expect((err as ScoreFailed).status).toBe(502);
	});

	it('Given_NetworkError_When_Score_Then_RejectsScoreFailed0', async () => {
		const invoke = vi.fn<Invoke>(async () => ({ data: null, error: { message: 'fetch failed' } }));
		await expect(functionScorer(invoke).score(audio(), REF)).rejects.toMatchObject({ status: 0 });
	});
});

describe('speechSession', () => {
	it('Given_Token_When_Session_Then_ReturnsTokenRegionExpiry', async () => {
		const session = {
			token: 'tok',
			region: 'southeastasia',
			expiresAt: '2026-12-01T10:09:00.000Z'
		};
		const invoke = vi.fn<Invoke>(async () => ({ data: session, error: null }));
		expect(await speechSession(invoke)).toEqual(session);
		expect(invoke).toHaveBeenCalledWith('speech/token', { method: 'POST' });
	});

	it('Given_401_When_Session_Then_RejectsScoreFailed401', async () => {
		const invoke = vi.fn<Invoke>(async () => ({
			data: null,
			error: { message: 'non-2xx', context: new Response('', { status: 401 }) }
		}));
		await expect(speechSession(invoke)).rejects.toMatchObject({ status: 401 });
	});
});

describe('fakeScorer', () => {
	it('Given_FakeError_When_Score_Then_RejectsAndRecordsCall', async () => {
		const scorer = fakeScorer(new ScoreFailed(422));
		const blob = audio();
		await expect(scorer.score(blob, REF)).rejects.toBeInstanceOf(ScoreFailed);
		expect(scorer.calls).toEqual([{ audio: blob, ref: REF }]);
	});

	it('Given_FakeResult_When_Score_Then_Fixed', async () => {
		const scorer = fakeScorer(SCORE);
		expect(await scorer.score(audio(), REF)).toEqual(SCORE);
		expect(scorer.calls).toHaveLength(1);
	});
});
