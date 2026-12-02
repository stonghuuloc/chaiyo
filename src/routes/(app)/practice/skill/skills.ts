import { mocksFor, thiLevel as thiOf } from '#lib/mock/index.js';
import { m } from '#lib/paraglide/messages.js';
import { bestMock, type State } from '#lib/study/index.js';
import { levelReady } from '../../(tabs)/practice/thi';

export const SKILL_KEYS = ['noi', 'doan', 'thi'] as const;
export type SkillKey = (typeof SKILL_KEYS)[number];

export const skillKey = (raw: string | null): SkillKey =>
	SKILL_KEYS.find((k) => k === raw) ?? 'noi';

export const thiLevel = (raw: string | null): number | undefined =>
	raw !== null && /^[1-6]$/.test(raw) ? Number(raw) : undefined;

type Text = () => string;

export type Entry = {
	icon: string;
	label: Text;
	title: Text;
	lead: Text;
	steps: [Text, Text, Text];
	sample: { label: Text; hanzi: Text; gloss: Text };
	note?: Text;
};

export const ENTRIES: Record<SkillKey, Entry> = {
	noi: {
		icon: 'i-fill-microphone',
		label: m.skill_noi_label,
		title: m.skill_noi_title,
		lead: m.chy58s2_noi_lead,
		steps: [m.chy58s2_noi_step1, m.chy58s2_noi_step2, m.chy58s2_noi_step3],
		sample: {
			label: m.chy58s2_noi_sample_label,
			hanzi: m.chy58s2_noi_sample_hanzi,
			gloss: m.chy58s2_noi_sample_gloss
		}
	},
	doan: {
		icon: 'i-fill-notebook',
		label: m.skill_doan_label,
		title: m.skill_doan_title,
		lead: m.skill_doan_lead,
		steps: [m.skill_doan_step1, m.skill_doan_step2, m.skill_doan_step3],
		sample: {
			label: m.skill_doan_sample_label,
			hanzi: m.skill_doan_sample_hanzi,
			gloss: m.skill_doan_sample_gloss
		}
	},
	thi: {
		icon: 'i-fill-diploma',
		label: m.skill_thi_label,
		title: m.skill_thi_title,
		lead: m.skill_thi_lead,
		steps: [m.skill_thi_step1, m.skill_thi_step2, m.skill_thi_step3],
		sample: {
			label: m.skill_thi_sample_label,
			hanzi: m.skill_thi_sample_hanzi,
			gloss: m.skill_thi_sample_gloss
		},
		note: m.skill_thi_note
	}
};

const thiNote = (level: number, lv = level): string =>
	lv < level
		? m.chy44s3_thi_passed()
		: lv === level
			? m.chy44s3_thi_current({ level: lv })
			: m.chy44s3_thi_next({ level: lv - 1 });

export const noteFor = (k: SkillKey, level?: number, lv?: number, online = true): string | null =>
	k === 'thi'
		? level === undefined
			? m.skill_thi_note()
			: thiNote(level, lv)
		: k === 'doan' && level !== undefined && level < 3
			? m.skill_doan_gate({ level })
			: !online || (k === 'doan' && level === undefined)
				? m.chy58s2_signin()
				: null;

export type MockRow = { id: string; title: string; sub: string; best?: number };

export function mockList(state: State, lv: number): { open: boolean; rows: MockRow[] } {
	const rows = mocksFor(lv).map((mock, i) => {
		const best = bestMock(state, mock.id);
		return {
			id: mock.id,
			title: m.chy56s1_generated({ n: i + 1 }),
			sub: m.chy56s1_generated_sub({ items: mock.items, minutes: mock.minutes }),
			...(best === undefined ? {} : { best })
		};
	});
	const level = thiOf(state);
	const open = rows.length > 0 && (lv < level || (lv === level && levelReady(state, lv)));
	return { open, rows };
}
