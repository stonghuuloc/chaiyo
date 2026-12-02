import { describe, expect, it, vi } from 'vitest';
import { handleGrade, type Assess } from './handler';
import weekend from './fixtures/azure-unscripted-weekend.json';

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
		assess?: unknown | Error | null;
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
	const assess =
		o.assess === null
			? null
			: vi.fn<Assess>(async () => {
					if (o.assess instanceof Error) throw o.assess;
					return (o.assess ?? weekend) as never;
				});
	const deps = {
		uid: vi.fn(async () => (o.uid === undefined ? LINH : o.uid)),
		level,
		take,
		model,
		assess
	};
	return { deps, level, take, model, assess };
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

const AUDIO_MARK = 'RIFF-NOI-AUDIO';
const KEY = 'secret-azure-key-123';
const NOI_OUTPUT = JSON.stringify({
	task: { score: 85, feedback_vi: 'Đúng đề.' },
	grammar: { score: 80, feedback_vi: 'Ngữ pháp ổn.' },
	vocab: { score: 75, feedback_vi: 'Từ vựng HSK 1 phù hợp.' },
	length: { score: 90, feedback_vi: 'Đủ dài.' },
	points: [],
	feedback_vi: 'Bạn nói rõ ràng.',
	label: 'exam score'
});
const noiForm = (
	o: { kind?: string; level?: string; prompt?: string; audio?: File | null } = {}
) => {
	const fd = new FormData();
	fd.set('kind', o.kind ?? 'noi');
	fd.set('level', o.level ?? '1');
	fd.set('prompt', o.prompt ?? 'h1-family');
	if (o.audio !== null)
		fd.set('audio', o.audio ?? new File([AUDIO_MARK], 'noi.wav', { type: 'audio/wav' }));
	return fd;
};
const noiPost = async (fd: FormData, length?: string) => {
	const encoded = new Response(fd);
	const body = new Uint8Array(await encoded.arrayBuffer());
	return new Request('http://x/functions/v1/grade', {
		method: 'POST',
		body,
		headers: {
			authorization: 'Bearer jwt',
			'content-type': encoded.headers.get('content-type')!,
			...(length === 'none' ? {} : { 'content-length': length ?? String(body.length) })
		}
	});
};
const noiSetup = (o: Parameters<typeof setup>[0] = {}) => setup({ model: NOI_OUTPUT, ...o });

describe('handleGrade noi', () => {
	it('Given_NoiFixture_Then_200TranscriptPron99Fluency99Label', async () => {
		const { deps, take, model, assess, level } = noiSetup();
		const { status, body, res } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(200);
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
		expect(body).toEqual({
			transcript: '我周末去公园然后和朋友一起吃饭。',
			pronunciation: 99,
			fluency: 99,
			rubric: {
				task: { score: 85, feedback_vi: 'Đúng đề.' },
				grammar: { score: 80, feedback_vi: 'Ngữ pháp ổn.' },
				vocab: { score: 75, feedback_vi: 'Từ vựng HSK 1 phù hợp.' },
				length: { score: 90, feedback_vi: 'Đủ dài.' }
			},
			points: [],
			feedback_vi: 'Bạn nói rõ ràng.',
			label: 'điểm ước tính'
		});
		expect(take).toHaveBeenCalledTimes(1);
		expect(take).toHaveBeenCalledWith(LINH);
		expect(level).not.toHaveBeenCalled();
		expect(assess).toHaveBeenCalledTimes(1);
		const [audio, type, signal] = assess!.mock.calls[0];
		expect(new TextDecoder().decode(audio)).toBe(AUDIO_MARK);
		expect(type).toBe('audio/wav');
		expect(signal).toBeInstanceOf(AbortSignal);
		expect(model).toHaveBeenCalledTimes(1);
		const sent = model!.mock.calls[0] as unknown as [
			{ system: string; messages: { content: string }[] }
		];
		expect(sent[0].system).toContain('HSK 1');
		expect(sent[0].messages[0].content).toContain('我周末去公园然后和朋友一起吃饭。');
	});

	it('Given_Assess_Then_15sTimeoutSignal', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');
		const { deps } = noiSetup();
		await send(await noiPost(noiForm()), deps);
		expect(timeout).toHaveBeenCalledWith(15_000);
		timeout.mockRestore();
	});

	it('Given_Retell_Then_PointsWithServerText', async () => {
		const out = JSON.parse(NOI_OUTPUT);
		out.points = [
			{ i: 1, hit: true },
			{ i: 2, hit: true },
			{ i: 3, hit: false }
		];
		const { deps } = noiSetup({ model: JSON.stringify(out) });
		const { status, body } = await send(await noiPost(noiForm({ prompt: 'h1-retell' })), deps);
		expect(status).toBe(200);
		expect(body.points).toEqual([
			{ text: '王丽', hit: true },
			{ text: '是老师', hit: true },
			{ text: '女儿五岁', hit: false }
		]);
	});

	it('Given_NoModel_Then_503NoTakeNoAssess', async () => {
		const { deps, take, assess } = noiSetup({ model: null });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(503);
		expect(body).toEqual({ error: 'grade not configured' });
		expect(take).not.toHaveBeenCalled();
		expect(assess).not.toHaveBeenCalled();
	});

	it('Given_NoAssess_Then_503NoTake', async () => {
		const { deps, take, model } = noiSetup({ assess: null });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(503);
		expect(body).toEqual({ error: 'speech not configured' });
		expect(take).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_NoUser_Then_401NoAssess', async () => {
		const { deps, assess } = noiSetup({ uid: null });
		expect((await send(await noiPost(noiForm()), deps)).status).toBe(401);
		expect(assess).not.toHaveBeenCalled();
	});

	const guard: [string, () => Promise<Request>, number][] = [
		['NoContentLength', () => noiPost(noiForm(), 'none'), 411],
		['Over1114112', () => noiPost(noiForm(), '1114113'), 413],
		[
			'Webm',
			() => noiPost(noiForm({ audio: new File(['x'], 'a.webm', { type: 'audio/webm' }) })),
			415
		],
		[
			'1048577Bytes',
			() =>
				noiPost(
					noiForm({ audio: new File([new Uint8Array(1_048_577)], 'a.wav', { type: 'audio/wav' }) })
				),
			413
		],
		['KindDoanMultipart', () => noiPost(noiForm({ kind: 'doan' })), 400],
		['Level0', () => noiPost(noiForm({ level: '0' })), 400],
		['Level7', () => noiPost(noiForm({ level: '7' })), 400],
		['LevelText', () => noiPost(noiForm({ level: 'one' })), 400],
		['PromptUnknown', () => noiPost(noiForm({ prompt: 'weekend' })), 400],
		['Level6PromptH1', () => noiPost(noiForm({ level: '6', prompt: 'h1-family' })), 400],
		['NoAudio', () => noiPost(noiForm({ audio: null })), 400]
	];
	for (const [name, req, code] of guard) {
		it(`Given_${name}_Then_${code}NoTakeNoAssess`, async () => {
			const { deps, take, assess, model } = noiSetup();
			const { status, body } = await send(await req(), deps);
			expect(status).toBe(code);
			if (
				[
					'KindDoanMultipart',
					'Level0',
					'Level7',
					'LevelText',
					'PromptUnknown',
					'Level6PromptH1'
				].includes(name)
			)
				expect(body).toEqual({ error: 'input' });
			expect(take).not.toHaveBeenCalled();
			expect(assess).not.toHaveBeenCalled();
			expect(model).not.toHaveBeenCalled();
		});
	}

	it('Given_NotForm_Then_400', async () => {
		const { deps, assess } = noiSetup();
		const req = new Request('http://x/functions/v1/grade', {
			method: 'POST',
			body: 'garbage',
			headers: {
				authorization: 'Bearer jwt',
				'content-type': 'multipart/form-data; boundary=zz',
				'content-length': '7'
			}
		});
		expect((await send(req, deps)).status).toBe(400);
		expect(assess).not.toHaveBeenCalled();
	});

	it('Given_TakeFalse_Then_429NoAssess', async () => {
		const { deps, assess, model } = noiSetup({ take: false });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(429);
		expect(body).toEqual({ error: 'limit' });
		expect(assess).not.toHaveBeenCalled();
		expect(model).not.toHaveBeenCalled();
	});

	it('Given_TakeThrows_Then_502NoAssess', async () => {
		const { deps, assess } = noiSetup({ take: new Error('rpc') });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
		expect(assess).not.toHaveBeenCalled();
	});

	it('Given_AssessThrows_Then_502TakeOnce', async () => {
		const { deps, take, model } = noiSetup({ assess: new Error('azure 500') });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
		expect(take).toHaveBeenCalledTimes(1);
		expect(model).not.toHaveBeenCalled();
	});

	const silent: [string, unknown][] = [
		['InitialSilence', { RecognitionStatus: 'InitialSilenceTimeout' }],
		['EmptyDisplay', { ...weekend, DisplayText: '  ' }],
		['NoNBest', { RecognitionStatus: 'Success', DisplayText: '我' }]
	];
	for (const [name, az] of silent) {
		it(`Given_${name}_Then_422NoModel`, async () => {
			const { deps, model } = noiSetup({ assess: az });
			const { status, body } = await send(await noiPost(noiForm()), deps);
			expect(status).toBe(422);
			expect(body).toEqual({ error: 'no speech' });
			expect(model).not.toHaveBeenCalled();
		});
	}

	it('Given_ModelBadOutput_Then_502', async () => {
		const { deps } = noiSetup({ model: JSON.stringify({ task: 'Good job' }) });
		const { status, body } = await send(await noiPost(noiForm()), deps);
		expect(status).toBe(502);
		expect(body).toEqual({ error: 'grade failed' });
	});

	it('Given_ModelThrows_Then_502', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { deps } = noiSetup({ model: new Error('anthropic: 500') });
		expect((await send(await noiPost(noiForm()), deps)).status).toBe(502);
		log.mockRestore();
	});

	it('Given_Noi_Then_DepsHaveNoStorageAndBodiesHoldNoKeyNoAudio', async () => {
		const { deps } = noiSetup();
		expect(Object.keys(deps).sort()).toEqual(['assess', 'level', 'model', 'take', 'uid']);
		const texts: string[] = [];
		for (const o of [
			{},
			{ assess: new Error(`azure 401 ${KEY}`) },
			{ take: false },
			{ model: 'x' }
		]) {
			const { deps: d } = noiSetup(o);
			const res = await handleGrade(await noiPost(noiForm()), d);
			texts.push(await res.text());
		}
		for (const t of texts) {
			expect(t).not.toContain(AUDIO_MARK);
			expect(t).not.toContain(KEY);
		}
	});
});
