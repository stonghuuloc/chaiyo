import type { ReminderRow, Usage } from '#lib/admin/usage.js';
import { LESSONS } from '#lib/curriculum/index.js';
import type { ChannelName } from '#lib/notify/channel.js';
import { m } from '#lib/paraglide/messages.js';

export const DAYS_KEY = 'chaiyo:usage-days';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

let picked: 7 | 30 | null = null;

export function readDays(store: Store): 7 | 30 {
	if (picked) return picked;
	try {
		return store.getItem(DAYS_KEY) === '30' ? 30 : 7;
	} catch {
		return 7;
	}
}

export function saveDays(store: Store, days: 7 | 30) {
	try {
		store.setItem(DAYS_KEY, String(days));
		picked = null;
	} catch {
		picked = days;
	}
}

const pct = (n: number, base: number) => (base > 0 ? Math.round((n / base) * 100) : 0);

export function lessonLabel(id: string): string {
	const lesson = LESSONS.find((l) => l.id === id);
	return lesson ? m.chy55s3_lesson({ n: lesson.n }) : id;
}

export const gateRows = (gates: Usage['gates']) =>
	gates.map((g) => ({
		label: lessonLabel(g.lesson),
		runs: g.runs,
		fails: g.fails,
		ratio: m.chy55s3_ratio({ fails: g.fails, runs: g.runs })
	}));

const ORDER = [
	'warmup',
	'tones',
	'finals',
	'initials',
	'spelling',
	'sandhi',
	'words',
	'grammar',
	'dialogue',
	'reading',
	'listenSpeak',
	'writing',
	'gate'
];

const SECTION_LABEL: Record<string, () => string> = {
	warmup: m.chy55s3_sec_warmup,
	tones: m.primer_section_tones,
	finals: m.primer_section_finals,
	initials: m.primer_section_initials,
	spelling: m.primer_section_spelling,
	sandhi: m.primer_section_sandhi,
	words: m.chy55s3_sec_words,
	grammar: m.chy55s3_sec_grammar,
	dialogue: m.chy55s3_sec_dialogue,
	reading: m.chy55s3_sec_reading,
	listenSpeak: m.chy55s3_sec_listenSpeak,
	writing: m.chy55s3_sec_writing,
	gate: m.chy55s3_sec_gate
};

const rank = (id: string) => {
	const i = ORDER.indexOf(id);
	return i < 0 ? ORDER.length : i;
};

export function sectionBars(row: Usage['dropoff'][number]) {
	const lesson = LESSONS.find((l) => l.id === row.lesson);
	const own = lesson ? ['warmup', ...lesson.sections, 'gate'] : [];
	const ids = [...new Set([...own, ...Object.keys(row.sections)])].sort(
		(a, b) => rank(a) - rank(b) || (rank(a) === ORDER.length ? a.localeCompare(b) : 0)
	);
	return ids.map((id) => {
		const n = row.sections[id] ?? 0;
		return { id, label: SECTION_LABEL[id]?.() ?? id, n, width: pct(n, row.started) };
	});
}

const CHANNELS: { channel: ChannelName; name: () => string; icon: string }[] = [
	{ channel: 'email', name: m.chy55s3_ch_email, icon: 'fill-letter' },
	{ channel: 'telegram', name: m.chy55s3_ch_telegram, icon: 'fill-plain' },
	{ channel: 'push', name: m.chy55s3_ch_push, icon: 'fill-bell' }
];

export const reminderBlocks = (rows: ReminderRow[]) =>
	CHANNELS.map(({ channel, name, icon }) => {
		const r = rows.find((x) => x.channel === channel) ?? { sent: 0, opened: 0, studied: 0 };
		return {
			channel,
			name: name(),
			icon,
			bars: [
				{ label: m.chy55s3_sent(), n: r.sent, width: pct(r.sent, r.sent) },
				{ label: m.chy55s3_opened(), n: r.opened, width: pct(r.opened, r.sent) },
				{ label: m.chy55s3_studied(), n: r.studied, width: pct(r.studied, r.sent) }
			]
		};
	});
