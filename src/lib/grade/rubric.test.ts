import { describe, expect, it } from 'vitest';
import { PROMPTS } from './prompts';
import { LABEL, parseRubric, rubricRequest, splitSentences } from './rubric';

const SENTENCES = ['我周末去公园。', '我们吃了很多饭。'];
const hsk3 = () => rubricRequest({ level: 3, prompt: PROMPTS.weekend, sentences: SENTENCES });

const raw = (o: unknown) => JSON.stringify(o);
const ROWS = [
	{ i: 1, ok: true, feedback_vi: 'Câu đúng ngữ pháp.' },
	{ i: 2, ok: false, feedback_vi: 'Thiếu lượng từ.' }
];

const walk = (node: unknown, visit: (o: Record<string, unknown>) => void) => {
	if (!node || typeof node !== 'object') return;
	const o = node as Record<string, unknown>;
	visit(o);
	for (const v of Object.values(o)) walk(v, visit);
};

describe('splitSentences', () => {
	it('Given_TwoSentencesNoFinalMark_When_Split_Then_2', () => {
		expect(splitSentences('我周末去公园。我们吃了很多饭')).toEqual([
			'我周末去公园。',
			'我们吃了很多饭'
		]);
	});

	it('Given_NewlinesAndBang_When_Split_Then_KeepsMarks', () => {
		expect(splitSentences('  太好了！你呢？\n\n我去了!  好吗?\n')).toEqual([
			'太好了！',
			'你呢？',
			'我去了!',
			'好吗?'
		]);
	});
});

describe('rubricRequest', () => {
	it('Given_Hsk3_When_Request_Then_ModelHaikuEffortLowSchemaNoTemperature', () => {
		const body = hsk3() as Record<string, unknown>;
		expect(body.model).toBe('claude-haiku-5-5');
		expect(body.max_tokens).toBe(4000);
		const format = (body.output_config as { format: { schema: unknown } }).format;
		expect(body.output_config).toEqual({
			effort: 'low',
			format: { type: 'json_schema', schema: format.schema }
		});
		expect(format.schema).toMatchObject({ type: 'object' });
		expect(body).not.toHaveProperty('temperature');
		expect(body).not.toHaveProperty('thinking');
		expect(body.messages).toEqual([
			{ role: 'user', content: `Đề: ${PROMPTS.weekend}\n1. 我周末去公园。\n2. 我们吃了很多饭。` }
		]);
	});

	it('Given_Schema_Then_AllObjectsClosedAndNoMinMax', () => {
		const objects: Record<string, unknown>[] = [];
		walk(hsk3().output_config.format.schema, (o) => {
			if (o.type === 'object') objects.push(o);
			expect(o).not.toHaveProperty('minimum');
			expect(o).not.toHaveProperty('maximum');
		});
		expect(objects).toHaveLength(2);
		for (const o of objects) expect(o.additionalProperties).toBe(false);
	});

	it('Given_Hsk3_Then_SystemSaysSentenceRubricAndTiengViet', () => {
		const { system } = hsk3();
		expect(system).toContain('HSK 3');
		expect(system).toContain('từng câu');
		expect(system).toContain('feedback_vi bằng tiếng Việt');
		expect(system).not.toContain('80–100 chữ');
	});

	it('Given_Hsk4_Then_SystemSaysParagraph80To100', () => {
		const { system } = rubricRequest({ level: 4, prompt: PROMPTS.weekend, sentences: SENTENCES });
		expect(system).toContain('HSK 4');
		expect(system).toContain('đoạn văn');
		expect(system).toContain('80–100 chữ');
		expect(system).toContain('feedback_vi bằng tiếng Việt');
	});
});

describe('parseRubric', () => {
	it('Given_ValidOutput_When_Parse_Then_LearnerTextAndLabel', () => {
		const rows = [ROWS[1], ROWS[0]];
		expect(parseRubric(raw({ score: 72, rows }), SENTENCES)).toEqual({
			sentences: [
				{ text: '我周末去公园。', ok: true, feedback_vi: 'Câu đúng ngữ pháp.' },
				{ text: '我们吃了很多饭。', ok: false, feedback_vi: 'Thiếu lượng từ.' }
			],
			score: 72,
			label: 'điểm ước tính'
		});
	});

	it('Given_ModelLabelOther_Then_LabelStaysDiemUocTinh', () => {
		const out = parseRubric(raw({ score: 72, rows: ROWS, label: 'điểm chính xác' }), SENTENCES);
		expect(out?.label).toBe(LABEL);
	});

	const bad: Record<string, string> = {
		MissingI: raw({ score: 72, rows: [ROWS[0], { ok: true, feedback_vi: 'x' }] }),
		IndexOutOfRange: raw({ score: 72, rows: [ROWS[0], { ...ROWS[1], i: 3 }] }),
		DuplicateIndex: raw({ score: 72, rows: [ROWS[0], { ...ROWS[1], i: 1 }] }),
		CountMismatch: raw({ score: 72, rows: [ROWS[0]] }),
		Score101: raw({ score: 101, rows: ROWS }),
		ScoreNegative: raw({ score: -1, rows: ROWS }),
		EmptyFeedback: raw({ score: 72, rows: [ROWS[0], { ...ROWS[1], feedback_vi: '  ' }] }),
		NotJson: '{score: 72'
	};
	for (const [name, input] of Object.entries(bad)) {
		it(`Given_${name}_Then_Null`, () => {
			expect(parseRubric(input, SENTENCES)).toBeNull();
		});
	}
});
