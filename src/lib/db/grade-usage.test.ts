import type { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb } from './fresh-db';
import { asLearner, asOwner } from './migrate';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const LINH = '11111111-1111-1111-1111-111111111111';
const HCM_TODAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;

let db: PGlite;
beforeEach(async () => {
	db = await freshDb();
	await db.exec(`insert into auth.users (id) values ('${LINH}');
		insert into grade_usage (learner_id, day, n) values ('${LINH}', ${HCM_TODAY} - 2, 3)`);
});
afterEach(() => db.close());

const take = () =>
	db
		.query<{ grade_take: boolean }>('select public.grade_take($1, 50)', [LINH])
		.then((r) => r.rows[0].grade_take);

const asAnon = () => db.exec('set role anon');

const VERBS = {
	Select: () => db.query('select * from grade_usage'),
	Insert: () =>
		db.query(`insert into grade_usage (learner_id, day, n) values ($1, ${HCM_TODAY}, 1)`, [LINH]),
	Update: () => db.query('update grade_usage set n = 0'),
	Delete: () => db.query('delete from grade_usage')
};

describe('grade_usage', () => {
	for (const [verb, run] of Object.entries(VERBS)) {
		it(`Given_Learner_When_${verb}_Then_42501`, async () => {
			await asLearner(db, LINH);
			await expect(run()).rejects.toMatchObject({ code: '42501' });
		});

		it(`Given_Anon_When_${verb}_Then_42501`, async () => {
			await asAnon();
			await expect(run()).rejects.toMatchObject({ code: '42501' });
		});
	}

	it('Given_50Takes_Then_AllTrue_And_51stFalse', async () => {
		const results: boolean[] = [];
		for (let i = 0; i < 50; i++) results.push(await take());
		expect(results.every(Boolean)).toBe(true);
		expect(await take()).toBe(false);
	});

	it('Given_RowYesterdayAt50_When_Take_Then_True', async () => {
		await db.exec(
			`insert into grade_usage (learner_id, day, n) values ('${LINH}', ${HCM_TODAY} - 1, 50)`
		);
		expect(await take()).toBe(true);
		const r = await db.query<{ n: number }>(
			`select n from grade_usage where learner_id = $1 and day = ${HCM_TODAY}`,
			[LINH]
		);
		expect(r.rows[0].n).toBe(1);
	});

	it('Given_Learner_When_CallGradeTake_Then_42501', async () => {
		await asLearner(db, LINH);
		await expect(take()).rejects.toMatchObject({ code: '42501' });
		await asOwner(db);
	});
});
