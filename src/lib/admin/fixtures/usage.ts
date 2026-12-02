import type { ReminderRow, Usage } from '#lib/admin/usage.js';

const ACTIVE = { today: 6, d7: 14, d30: 23 };

const drop = (lesson: string, n: number[]) => ({
	lesson,
	started: n[0],
	sections: Object.fromEntries(
		['warmup', 'words', 'grammar', 'dialogue', 'listenSpeak', 'writing', 'gate'].map((k, i) => [
			k,
			n[i]
		])
	)
});

export const USAGE_7: Usage = {
	active: ACTIVE,
	gates: [
		{ lesson: 'h0-00', runs: 11, fails: 2 },
		{ lesson: 'h1-01', runs: 9, fails: 4 }
	],
	dropoff: [drop('h1-01', [14, 14, 13, 12, 12, 11, 11]), drop('h1-02', [12, 12, 11, 10, 9, 9, 9])]
};

export const USAGE_30: Usage = {
	active: ACTIVE,
	gates: [
		{ lesson: 'h0-00', runs: 21, fails: 5 },
		{ lesson: 'h1-01', runs: 16, fails: 7 }
	],
	dropoff: [
		drop('h1-01', [23, 22, 21, 20, 19, 18, 17]),
		drop('h1-02', [19, 18, 17, 14, 13, 12, 11])
	]
};

export const REMINDERS_7: ReminderRow[] = [
	{ channel: 'email', sent: 14, opened: 9, studied: 6 },
	{ channel: 'telegram', sent: 10, opened: 8, studied: 6 },
	{ channel: 'push', sent: 7, opened: 3, studied: 1 }
];

export const REMINDERS_30: ReminderRow[] = [
	{ channel: 'email', sent: 48, opened: 27, studied: 17 },
	{ channel: 'telegram', sent: 36, opened: 29, studied: 21 },
	{ channel: 'push', sent: 22, opened: 9, studied: 4 }
];
