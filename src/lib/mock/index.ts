import { bestMock, currentLevel, type State } from '../study';

export type MockEntry = { id: string; level: number; items: number; minutes: number };

export const MOCKS: readonly MockEntry[] = [{ id: 'h1-mock-1', level: 1, items: 40, minutes: 32 }];

export const MOCK_PASS = 120;

export const mocksFor = (level: number): MockEntry[] => MOCKS.filter((m) => m.level === level);

const passed = (s: State, level: number) =>
	mocksFor(level).some((m) => (bestMock(s, m.id) ?? -Infinity) >= MOCK_PASS);

export const thiLevel = (s: State): number =>
	Math.min(
		currentLevel(s),
		...MOCKS.filter((m) => m.level > s.placed && !passed(s, m.level)).map((m) => m.level)
	);
