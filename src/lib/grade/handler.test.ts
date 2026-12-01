import { describe, expect, it, vi } from 'vitest';
import { handleGrade } from './handler';

const LINH = '11111111-1111-1111-1111-111111111111';
const AC4_TEXT = '我周末去公园。我们吃了很多饭。';
const INPUT = { kind: 'doan', level: 3, prompt: 'weekend', text: AC4_TEXT };
const OUTPUT = JSON.stringify({
	score: 72,
	rows: [
		{ i: 1, ok: true, feedback_vi: 'Câu đúng.' },
		{ i: 2, ok: false, feedback_vi: 'Thêm 了 sau động từ.' }
	]
});

const post = (body: unknown, raw?: string) =>
	new Request('http://x/functions/v1/grade', {
		method: 'POST',
		headers: { authorization: 'Bearer jwt' },
		body: raw ?? JSON.stringify(body)
	});

const setup = (
	o: {
		uid?: string | null;
		level?: number | null | Error;
		take?: boolean | Error;
		model?: string | Error | null;
	} = {}
) => {
	const level = vi.fn(async () => {
		if (o.level instanceof Error) throw o.level;
		return o.level === undefined ? 3 : o.level;
	});
	const take = vi.fn(async () => {
		if (o.take instanceof Error) throw o.take;
		return o.take ?? true;
	});
	const model =
		o.model === null
			? null
			: vi.fn(async () => {
					if (o.model instanceof Error) throw o.model;
					return o.model ?? OUTPUT;
				});
	const deps = {
		uid: vi.fn(async () => (o.uid === undefined ? LINH : o.uid)),
		level,
		take,
		model
	};
	return { deps, level, take, model };
};

const send = async (req: Request, deps: ReturnType<typeof setup>['deps']) => {
	const res = await handleGrade(req, deps);
	return { status: res.status, body: res.status === 204 ? null : await res.json(), res };
};

describe('handleGrade', () => {
	it('Given_Options_Then_204Cors', async () => {
		const { deps } = setup();
		const { status, res } = await send(new Request('http://x', { method: 'OPTIONS' }), deps);
		expect(status).toBe(204);
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
	});

	it('Given_NoUser_Then_401', async () => {
		const { deps, take } = setup({ uid: null });
		expect((await send(post(INPUT), deps)).status).toBe(401);
		expect(take).not.toHaveBeenCalled();
	});

	it('Given_NoModel_Then_503AndNoTake', async () => {
		const { deps, take } = setup({ model: null });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(503);
		expect(body).toEqual({ error: 'grade not configured' });
		expect(take).not.toHaveBeenCalled();
	});

	const bad: Record<string, Request> = {
		KindNoi: post({ ...INPUT, kind: 'noi' }),
		Level0: post({ ...INPUT, level: 0 }),
		Level7: post({ ...INPUT, level: 7 }),
		PromptOther: post({ ...INPUT, prompt: '写你的家。' }),
		TextBlank: post({ ...INPUT, text: '   ' }),
		Text401Chars: post({ ...INPUT, text: '我'.repeat(401) }),
		'13Sentences': post({ ...INPUT, text: '我好。'.repeat(13) }),
		BadJson: post(null, '{kind:')
	};
	for (const [name, req] of Object.entries(bad)) {
		it(`Given_${name}_Then_400`, async () => {
			const { deps, take, model } = setup();
			const { status, body } = await send(req, deps);
			expect(status).toBe(400);
			expect(body).toEqual({ error: 'input' });
			expect(take).not.toHaveBeenCalled();
			expect(model).not.toHaveBeenCalled();
		});
	}

	it('Given_Level2_Then_403AndNoTakeNoModel', async () => {
		const { deps, take, model } = setup();
		const { status, body } = await send(post({ ...INPUT, level: 2, text: '我周末去公园。' }), deps);
		expect(status).toBe(403);
		expect(body).toEqual({ error: 'level' });
		expect(take).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_BodyLevel3ServerLevel1_Then_403AndNoTakeNoModel', async () => {
		const { deps, level, take, model } = setup({ level: 1 });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(403);
		expect(body).toEqual({ error: 'level' });
		expect(level).toHaveBeenCalledWith(LINH);
		expect(take).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_ServerLevelMissing_Then_403AndNoTakeNoModel', async () => {
		const { deps, take, model } = setup({ level: null });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(403);
		expect(body).toEqual({ error: 'level' });
		expect(take).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_ServerLevelThrows_Then_502CorsAndNoTakeNoModel', async () => {
		const { deps, take, model } = setup({ level: new Error('db down') });
		const { status, body, res } = await send(post(INPUT), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
		expect(take).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_BodyLevel6ServerLevel3_Then_Level3SentenceRubric', async () => {
		const { deps, model } = setup({ level: 3 });
		expect((await send(post({ ...INPUT, level: 6 }), deps)).status).toBe(200);
		const sent = model!.mock.calls[0] as unknown as [{ system: string }];
		expect(sent[0].system).toContain('HSK 3.');
		expect(sent[0].system).toContain('Chấm từng câu');
	});

	it('Given_BodyLevel4ServerLevel5_Then_Level4ParagraphRubric', async () => {
		const { deps, model } = setup({ level: 5 });
		expect((await send(post({ ...INPUT, level: 4 }), deps)).status).toBe(200);
		const sent = model!.mock.calls[0] as unknown as [{ system: string }];
		expect(sent[0].system).toContain('HSK 4.');
		expect(sent[0].system).toContain('Chấm cả đoạn');
	});

	it('Given_TakeThrows_Then_502CorsAndNoModel', async () => {
		const { deps, model } = setup({ take: new Error('rpc failed') });
		const { status, body, res } = await send(post(INPUT), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_TakeFalse_Then_429AndNoModel', async () => {
		const { deps, take, model } = setup({ take: false });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(429);
		expect(body).toEqual({ error: 'limit' });
		expect(take).toHaveBeenCalledWith(LINH);
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_Ac4Text_Then_200TwoRowsScore72Label', async () => {
		const { deps, take, model } = setup();
		const { status, body, res } = await send(post(INPUT), deps);
		expect(status).toBe(200);
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
		expect(body).toEqual({
			sentences: [
				{ text: '我周末去公园。', ok: true, feedback_vi: 'Câu đúng.' },
				{ text: '我们吃了很多饭。', ok: false, feedback_vi: 'Thêm 了 sau động từ.' }
			],
			score: 72,
			label: 'điểm ước tính'
		});
		expect(take).toHaveBeenCalledTimes(1);
		expect(model).toHaveBeenCalledTimes(1);
		const sent = model!.mock.calls[0] as unknown as [{ model: string; messages: unknown }];
		expect(sent[0].model).toBe('claude-haiku-5-5');
		expect(sent[0].messages).toEqual([
			{ role: 'user', content: 'Đề: 介绍一下你的周末。\n1. 我周末去公园。\n2. 我们吃了很多饭。' }
		]);
	});

	it('Given_ModelThrows_Then_502TakeCalledOnceErrorLoggedWithoutText', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { deps, take } = setup({ model: new Error('anthropic: 500') });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
		expect(take).toHaveBeenCalledTimes(1);
		expect(log).toHaveBeenCalledTimes(1);
		const logged = log.mock.calls.flat().map(String).join(' ');
		expect(logged).toContain('anthropic: 500');
		expect(logged).not.toContain('公园');
		log.mockRestore();
	});

	it('Given_ModelBadOutput_Then_502', async () => {
		const { deps } = setup({ model: JSON.stringify({ score: 72, rows: [] }) });
		const { status, body } = await send(post(INPUT), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
	});
});
