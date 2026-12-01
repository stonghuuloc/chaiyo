export const PROMPTS = { weekend: '介绍一下你的周末。' } as const;

export type PromptId = keyof typeof PROMPTS;
