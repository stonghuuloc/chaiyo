import { z } from 'zod';
import type { NoiPrompt } from './prompts';
import { modelRequest } from './rubric';

const VI = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

export const CRITERIA = ['task', 'grammar', 'vocab', 'length'] as const;
export type Criterion = (typeof CRITERIA)[number];
export type Graded = { score: number; feedback_vi: string };
export type NoiPoint = { text: string; hit: boolean };
export type NoiRubric = {
	rubric: Record<Criterion, Graded>;
	points: NoiPoint[];
	feedback_vi: string;
};

const closed = (properties: Record<string, unknown>) => ({
	type: 'object',
	additionalProperties: false,
	required: Object.keys(properties),
	properties
});

const graded = closed({ score: { type: 'integer' }, feedback_vi: { type: 'string' } });

const schema = closed({
	...Object.fromEntries(CRITERIA.map((c) => [c, graded])),
	points: {
		type: 'array',
		items: closed({ i: { type: 'integer' }, hit: { type: 'boolean' } })
	},
	feedback_vi: { type: 'string' }
});

const system = (p: NoiPrompt) =>
	[
		`Bạn là giáo viên tiếng Trung chấm bài nói của người học HSK ${p.level}.`,
		'Bài nói là chữ do máy nghe ghi lại, có thể sai vài chữ đồng âm.',
		'Chấm 4 tiêu chí, mỗi tiêu chí { score, feedback_vi } với score là số nguyên từ 0 đến 100:',
		'- task: trả lời đúng đề;',
		'- grammar: đúng ngữ pháp;',
		`- vocab: dùng từ vựng HSK ${p.level};`,
		`- length: độ dài, mục tiêu ≥ ${p.minChars} chữ.`,
		p.points
			? `Đề là kể lại đoạn văn. Mỗi ý chính dưới đây nhận đúng 1 dòng { i, hit }, hit = true khi bài nói có ý đó:\n${p.points.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
			: 'points là mảng rỗng [].',
		'Viết mọi feedback_vi bằng tiếng Việt, ngắn gọn; feedback_vi ngoài cùng là nhận xét chung cả bài.'
	].join('\n');

export const noiRequest = (o: { prompt: NoiPrompt; transcript: string }) => ({
	...modelRequest(schema),
	system: system(o.prompt),
	messages: [
		{
			role: 'user',
			content: `Đề: ${o.prompt.zh}\nBài nói (máy nghe): ${o.transcript}`
		}
	]
});

const feedback = z.string().trim().min(1).regex(VI);
const Grade = z.object({ score: z.number().int().min(0).max(100), feedback_vi: feedback });
const Output = z.object({
	task: Grade,
	grammar: Grade,
	vocab: Grade,
	length: Grade,
	points: z.array(z.object({ i: z.number().int(), hit: z.boolean() })),
	feedback_vi: feedback
});

export function parseNoi(raw: string, prompt: NoiPrompt): NoiRubric | null {
	let json: unknown;
	try {
		json = JSON.parse(raw);
	} catch {
		return null;
	}
	const out = Output.safeParse(json);
	if (!out.success) return null;
	const texts = prompt.points ?? [];
	const byIndex = new Map(out.data.points.map((p) => [p.i, p.hit]));
	if (out.data.points.length !== texts.length || byIndex.size !== texts.length) return null;
	const points = texts.map((text, k) => ({ text, hit: byIndex.get(k + 1) }));
	if (points.some((p) => p.hit === undefined)) return null;
	const { task, grammar, vocab, length } = out.data;
	return {
		rubric: { task, grammar, vocab, length },
		points: points as NoiPoint[],
		feedback_vi: out.data.feedback_vi
	};
}
