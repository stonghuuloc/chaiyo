import { MOCKS, type MockEntry } from '#lib/mock/index.js';
import { apply, initialState, type State } from '#lib/study/index.js';
import { describe, expect, it } from 'vitest';
import { ENTRIES, SKILL_KEYS, mockList, noteFor, skillKey, thiLevel } from './skills';

describe('skill entries', () => {
	it.each([
		['noi', 'Đọc to, app chấm phát âm'],
		['doan', 'Viết câu, rồi viết đoạn ngắn'],
		['thi', 'Thi thử HSK 1, như thi thật']
	] as const)('Given_EachKey_%s_Then_TitleEqualsAc1Example', (k, title) => {
		// Arrange
		// Act
		const entry = ENTRIES[k];
		// Assert
		expect(entry.title()).toBe(title);
	});

	it.each(SKILL_KEYS)('Given_EachKey_%s_Then_ThreeStepsOneSample', (k) => {
		// Arrange
		// Act
		const entry = ENTRIES[k];
		// Assert
		expect(entry.steps).toHaveLength(3);
		expect(entry.steps.every((s) => s().length > 0)).toBe(true);
		expect(entry.sample.hanzi()).not.toBe('');
	});

	it.each([
		[null, 'noi'],
		['zzz', 'noi'],
		['', 'noi'],
		['doan', 'doan'],
		['thi', 'thi']
	] as const)('Given_%s_When_SkillKey_Then_%s', (raw, expected) => {
		// Arrange
		// Act
		const k = skillKey(raw);
		// Assert
		expect(k).toBe(expected);
	});
});

describe('noteFor', () => {
	it('Given_DoanLevel1_Then_Ac3Literal', () => {
		// Arrange
		// Act
		const note = noteFor('doan', 1);
		// Assert
		expect(note).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 1.');
	});

	it('Given_DoanLevel2_Then_Hsk2Line', () => {
		// Arrange
		// Act
		const note = noteFor('doan', 2);
		// Assert
		expect(note).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 2.');
	});

	it.each([3, 6])('Given_DoanLevel%s_Then_Null', (level) => {
		expect(noteFor('doan', level)).toBeNull();
	});

	it('Given_DoanNoLevel_Then_Signin', () => {
		expect(noteFor('doan')).toBe('Đăng nhập và có mạng để app chấm bài.');
	});

	it.each(['noi', 'doan'] as const)('Given_Offline_%s_Then_Signin', (k) => {
		expect(noteFor(k, 3, undefined, false)).toBe('Đăng nhập và có mạng để app chấm bài.');
		expect(noteFor(k, undefined, undefined, false)).toBe('Đăng nhập và có mạng để app chấm bài.');
	});

	it('Given_DoanLevel1Offline_Then_Gate', () => {
		expect(noteFor('doan', 1, undefined, false)).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 1.');
	});

	it.each([1, undefined])('Given_NoiLevel%s_Then_Null', (level) => {
		expect(noteFor('noi', level)).toBeNull();
	});

	it('Given_NoiAndDoan_Then_NoDemoCopy', () => {
		expect(ENTRIES.noi.note).toBeUndefined();
		expect(ENTRIES.doan.note).toBeUndefined();
	});

	it('Given_NoiEntry_Then_Chy58s2Copy', () => {
		expect(ENTRIES.noi.lead()).toContain('trả lời câu hỏi hoặc kể lại');
		expect(ENTRIES.noi.steps.map((s) => s())).toEqual([
			'Đọc đề',
			'Giữ nút đỏ, nói, thả khi xong',
			'Xem điểm và nhận xét, rồi nói lại'
		]);
		expect(ENTRIES.noi.sample.hanzi()).toBe('你家有几口人？');
	});

	const LV1 = 'Mở khi bạn qua bài cuối của HSK 1.';
	const PASSED = 'Bạn đã đỗ cấp này, làm lại để giữ phong độ.';

	it('Given_ThiHsk1Lv1_Then_Ac4Lv1Literal', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 1, 1);
		// Assert
		expect(note).toBe(LV1);
	});

	it('Given_ThiHsk1NoLv_Then_Ac4Lv1Literal', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 1, undefined);
		// Assert
		expect(note).toBe(LV1);
	});

	it('Given_ThiHsk1Lv2_Then_Ac4Lv2Literal', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 1, 2);
		// Assert
		expect(note).toBe('Mở khi bạn đỗ thi thử HSK 1.');
	});

	it('Given_ThiHsk1Lv3_Then_PassMockHsk2', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 1, 3);
		// Assert
		expect(note).toBe('Mở khi bạn đỗ thi thử HSK 2.');
	});

	it('Given_ThiHsk2Lv2_Then_CurrentLineHsk2', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 2, 2);
		// Assert
		expect(note).toBe('Mở khi bạn qua bài cuối của HSK 2.');
	});

	it('Given_ThiHsk2Lv1_Then_PassedLine', () => {
		// Arrange
		// Act
		const note = noteFor('thi', 2, 1);
		// Assert
		expect(note).toBe(PASSED);
	});

	it('Given_ThiNoLevelLv2_Then_S1ThiNote', () => {
		// Arrange
		// Act
		const note = noteFor('thi', undefined, 2);
		// Assert
		expect(note).toBe('Chưa có đề trong bản demo.');
	});

	it('Given_DoanHsk1Lv3_Then_Ac3Literal', () => {
		// Arrange
		// Act
		const note = noteFor('doan', 1, 3);
		// Assert
		expect(note).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 1.');
	});

	it('Given_NoiHsk1Lv2_Then_Null', () => {
		expect(noteFor('noi', 1, 2)).toBeNull();
	});
});

describe('thiLevel', () => {
	it.each(['1', '2', '3', '4', '5', '6'])('Given_ValidLv_%s_Then_Number', (raw) => {
		// Arrange
		// Act
		const lv = thiLevel(raw);
		// Assert
		expect(lv).toBe(Number(raw));
	});

	it.each([null, '', '0', '7', '1.5', 'x', ' 2'])('Given_InvalidLv_%s_Then_Undefined', (raw) => {
		// Arrange
		// Act
		const lv = thiLevel(raw);
		// Assert
		expect(lv).toBeUndefined();
	});
});

describe('mockList', () => {
	const curriculum = {
		lessons: [
			{ id: 'a', level: 1, sections: [], words: [] },
			{ id: 'b', level: 2, sections: [], words: [] }
		]
	};
	const state = (passedA: boolean, level2 = false) => {
		const s = initialState({ curriculum });
		s.lessons.a.passed = passedA;
		s.lessons.b.unlocked = level2;
		return s;
	};
	const exam = (s: State, total: string) =>
		apply(
			s,
			{
				id: `m-${total}`,
				at: '2026-12-01T00:00:00Z',
				questionId: 'h1-mock-1',
				contentSha: 's',
				correct: null,
				ms: 0,
				answer: total,
				step: { kind: 'mock', level: 1, mode: 'exam' }
			},
			new Date('2026-12-01T00:00:00Z')
		).state;

	it('Given_Hsk1Locked_When_MockList_Then_Closed', () => {
		expect(mockList(state(false), 1).open).toBe(false);
	});

	it('Given_Hsk1AllPassed_When_MockList_Then_OpenOneRowNoBest', () => {
		expect(mockList(state(true), 1)).toEqual({
			open: true,
			rows: [{ id: 'h1-mock-1', title: 'Đề 1', sub: '40 câu · 32 phút' }]
		});
	});

	it('Given_Level2Learner_When_MockListLv1_Then_Open', () => {
		expect(mockList(state(true, true), 1).open).toBe(true);
	});

	it('Given_Level2Hsk1UnpassedNoExam_When_MockListLv1_Then_ClosedLikeT2T3', () => {
		expect(mockList(state(false, true), 1).open).toBe(false);
	});

	it('Given_Level2AllPassedNoHsk1Exam_When_MockListLv2_Then_ClosedLikeT2T3', () => {
		// Arrange
		const s = state(true, true);
		s.lessons.b.passed = true;
		const mocks = MOCKS as MockEntry[];
		mocks.push({ id: 'h2-mock-1', level: 2, items: 60, minutes: 50 });
		try {
			// Act
			const list = mockList(s, 2);
			// Assert
			expect(list.rows).toHaveLength(1);
			expect(list.open).toBe(false);
			expect(mockList(exam(s, '130'), 2).open).toBe(true);
			expect(mockList(exam(state(false, true), '130'), 1).open).toBe(true);
		} finally {
			mocks.pop();
		}
	});

	it('Given_Exam135_When_MockList_Then_Best135', () => {
		expect(mockList(exam(state(true), '135'), 1).rows[0].best).toBe(135);
	});

	it('Given_Lv2_When_MockList_Then_NoRows', () => {
		expect(mockList(state(true, true), 2)).toEqual({ open: false, rows: [] });
	});
});
