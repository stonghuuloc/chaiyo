import { describe, expect, it } from 'vitest';
import { noiRequest, parseNoi } from './noi';
import { NOI_PROMPTS } from './prompts';

const FAMILY = NOI_PROMPTS['h1-family'];
const RETELL = NOI_PROMPTS['h1-retell'];
const crit = (score = 80, feedback_vi = 'Tốt, nhưng thiếu 了') => ({ score, feedback_vi });
const out = (o: Record<string, unknown> = {}) =>
	JSON.stringify({
		task: crit(),
		grammar: crit(70),
		vocab: crit(90),
		length: crit(60),
		points: [],
		feedback_vi: 'Bạn trả lời đúng đề.',
		...o
	});
const hits = [
	{ i: 1, hit: true },
	{ i: 2, hit: false },
	{ i: 3, hit: true }
];

describe('noiRequest', () => {
	it('Given_H1Family_When_Request_Then_ModelEffortSchemaNoTemperature', () => {
		const r = noiRequest({ prompt: FAMILY, transcript: '我家有三口人' });
		expect(r.model).toBe('claude-haiku-5-5');
		expect(r.max_tokens).toBe(4000);
		expect(r.output_config.effort).toBe('low');
		expect(r.output_config.format.type).toBe('json_schema');
		expect(r).not.toHaveProperty('temperature');
	});

	it('Given_Schema_Then_ClosedNoMinMax', () => {
		const { schema } = noiRequest({ prompt: FAMILY, transcript: 'x' }).output_config.format;
		const text = JSON.stringify(schema);
		expect(text).not.toMatch(/minimum|maximum|minItems|maxItems|minLength|maxLength/);
		const objects: Record<string, unknown>[] = [];
		const walk = (n: unknown) => {
			if (!n || typeof n !== 'object') return;
			const o = n as Record<string, unknown>;
			if (o.type === 'object') objects.push(o);
			Object.values(o).forEach(walk);
		};
		walk(schema);
		expect(objects.length).toBeGreaterThanOrEqual(6);
		for (const o of objects) {
			expect(o.additionalProperties).toBe(false);
			expect(o.required).toEqual(Object.keys(o.properties as object));
		}
		expect(Object.keys((schema as { properties: object }).properties)).toEqual([
			'task',
			'grammar',
			'vocab',
			'length',
			'points',
			'feedback_vi'
		]);
	});

	it('Given_H1Family_Then_SystemHsk1Criteria8ChuTiengViet', () => {
		const { system } = noiRequest({ prompt: FAMILY, transcript: 'x' });
		expect(system).toContain('HSK 1');
		for (const c of ['task', 'grammar', 'vocab', 'length']) expect(system).toContain(c);
		expect(system).toContain('≥ 8 chữ');
		expect(system).toContain('feedback_vi bằng tiếng Việt');
		expect(system).not.toMatch(/^1\. /m);
	});

	it('Given_Retell_Then_SystemListsThreePoints', () => {
		const { system } = noiRequest({ prompt: RETELL, transcript: 'x' });
		expect(system).toContain('1. 王丽\n2. 是老师\n3. 女儿五岁');
	});

	it('Given_Transcript_Then_UserMessageHoldsIt', () => {
		const { messages } = noiRequest({ prompt: RETELL, transcript: '王丽是老师' });
		expect(messages).toHaveLength(1);
		expect(messages[0].role).toBe('user');
		expect(messages[0].content).toContain(`Đề: ${RETELL.zh}`);
		expect(messages[0].content).toContain('Bài nói (máy nghe): 王丽是老师');
	});
});

describe('parseNoi', () => {
	it('Given_ValidAnswer_When_Parse_Then_Rubric', () => {
		expect(parseNoi(out(), FAMILY)).toEqual({
			rubric: { task: crit(), grammar: crit(70), vocab: crit(90), length: crit(60) },
			points: [],
			feedback_vi: 'Bạn trả lời đúng đề.'
		});
	});

	it('Given_ValidRetell_When_Parse_Then_PointsTextFromServer', () => {
		const shuffled = [hits[2], hits[0], hits[1]];
		expect(parseNoi(out({ points: shuffled }), RETELL)?.points).toEqual([
			{ text: '王丽', hit: true },
			{ text: '是老师', hit: false },
			{ text: '女儿五岁', hit: true }
		]);
	});

	it('Given_ModelLabel_Then_NotInOutput', () => {
		const r = parseNoi(out({ label: 'exam score' }), FAMILY);
		expect(r).not.toBeNull();
		expect(r).not.toHaveProperty('label');
	});

	it.each([
		['Score101', out({ task: crit(101) }), FAMILY],
		['ScoreNeg', out({ grammar: crit(-1) }), FAMILY],
		['ScoreFloat', out({ vocab: crit(50.5) }), FAMILY],
		['EmptyFeedback', out({ length: crit(60, '  ') }), FAMILY],
		['EnglishFeedback', out({ task: crit(80, 'Good job') }), FAMILY],
		['EnglishOverall', out({ feedback_vi: 'Good job' }), FAMILY],
		['PointMissing', out({ points: hits.slice(0, 2) }), RETELL],
		['PointDup', out({ points: [hits[0], hits[0], hits[2]] }), RETELL],
		['PointOutOfRange', out({ points: [hits[0], hits[1], { i: 4, hit: true }] }), RETELL],
		['AnswerWithPoints', out({ points: [hits[0]] }), FAMILY],
		['MissingCriterion', JSON.stringify({ task: crit(), points: [], feedback_vi: 'Tốt' }), FAMILY],
		['NotJson', 'Good job', FAMILY]
	])('Given_%s_Then_Null', (_, raw, prompt) => {
		expect(parseNoi(raw, prompt)).toBeNull();
	});
});
