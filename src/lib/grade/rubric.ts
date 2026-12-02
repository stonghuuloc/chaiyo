import { z } from 'zod';

export const LABEL = 'điểm ước tính';

export type GradedSentence = { text: string; ok: boolean; feedback_vi: string };
export type GradeResult = { sentences: GradedSentence[]; score: number; label: typeof LABEL };

export const splitSentences = (t: string) =>
	t
		.split(/(?<=[。！？!?])|\n/)
		.map((s) => s.trim())
		.filter(Boolean);

const schema = {
	type: 'object',
	additionalProperties: false,
	required: ['score', 'rows'],
	properties: {
		score: { type: 'integer' },
		rows: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['i', 'ok', 'feedback_vi'],
				properties: {
					i: { type: 'integer' },
					ok: { type: 'boolean' },
					feedback_vi: { type: 'string' }
				}
			}
		}
	}
};

const SENTENCE_RUBRIC =
	'Chấm từng câu theo 3 tiêu chí: đúng đề bài, đúng ngữ pháp, dùng từ vựng đúng cấp độ.';
const PARAGRAPH_RUBRIC =
	'Chấm cả đoạn văn theo 4 tiêu chí: đúng đề bài, đúng ngữ pháp, dùng từ vựng đúng cấp độ, các câu nối mạch lạc. Độ dài mục tiêu: 80–100 chữ.';

const system = (level: number) =>
	[
		`Bạn là giáo viên tiếng Trung chấm bài viết của người học HSK ${level}.`,
		level <= 3 ? SENTENCE_RUBRIC : PARAGRAPH_RUBRIC,
		'Mỗi câu đánh số trong bài nhận đúng 1 dòng { i, ok, feedback_vi }: i là số thứ tự câu, ok = true khi câu không có lỗi.',
		'Viết feedback_vi bằng tiếng Việt, ngắn gọn; nếu câu sai, chỉ ra lỗi và cách sửa.',
		'score là điểm ước tính cả bài, số nguyên từ 0 đến 100.'
	].join('\n');

export const modelRequest = <S>(schema: S) => ({
	model: 'claude-haiku-5-5',
	max_tokens: 4000,
	output_config: { effort: 'low', format: { type: 'json_schema', schema } }
});

export const rubricRequest = (o: { level: number; prompt: string; sentences: string[] }) => ({
	...modelRequest(schema),
	system: system(o.level),
	messages: [
		{
			role: 'user',
			content: `Đề: ${o.prompt}\n${o.sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
		}
	]
});

const Output = z.object({
	score: z.number().int().min(0).max(100),
	rows: z.array(
		z.object({ i: z.number().int(), ok: z.boolean(), feedback_vi: z.string().trim().min(1) })
	)
});

export function parseRubric(raw: string, sentences: string[]): GradeResult | null {
	let json: unknown;
	try {
		json = JSON.parse(raw);
	} catch {
		return null;
	}
	const out = Output.safeParse(json);
	if (!out.success || out.data.rows.length !== sentences.length) return null;
	const byIndex = new Map(out.data.rows.map((r) => [r.i, r]));
	if (byIndex.size !== sentences.length) return null;
	const rows = sentences.map((text, k) => {
		const r = byIndex.get(k + 1);
		return r && { text, ok: r.ok, feedback_vi: r.feedback_vi };
	});
	if (rows.some((r) => !r)) return null;
	return { sentences: rows as GradedSentence[], score: out.data.score, label: LABEL };
}
