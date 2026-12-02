export const PROMPTS = { weekend: '介绍一下你的周末。' } as const;

export type NoiPrompt = {
	id: string;
	level: number;
	kind: 'answer' | 'retell';
	zh: string;
	vi: string;
	minChars: number;
	points?: [string, string, string];
};

const RETELL_VI = 'Đọc đoạn này rồi kể lại bằng lời của bạn.';

const LIST: NoiPrompt[] = [
	{
		id: 'h1-family',
		level: 1,
		kind: 'answer',
		zh: '你家有几口人？',
		vi: 'Nhà bạn có mấy người?',
		minChars: 8
	},
	{
		id: 'h1-retell',
		level: 1,
		kind: 'retell',
		zh: '我叫王丽，我是老师。我有一个女儿，她五岁。',
		vi: RETELL_VI,
		minChars: 8,
		points: ['王丽', '是老师', '女儿五岁']
	},
	{
		id: 'h2-weekend',
		level: 2,
		kind: 'answer',
		zh: '你周末常常做什么？',
		vi: 'Cuối tuần bạn thường làm gì?',
		minChars: 15
	},
	{
		id: 'h2-retell',
		level: 2,
		kind: 'retell',
		zh: '昨天下雨了，我没去公司，在家看了一天书。',
		vi: RETELL_VI,
		minChars: 15,
		points: ['下雨', '没去公司', '在家看书']
	},
	{
		id: 'h3-hobby',
		level: 3,
		kind: 'answer',
		zh: '你有什么爱好？为什么喜欢？',
		vi: 'Bạn có sở thích gì? Vì sao bạn thích?',
		minChars: 30
	},
	{
		id: 'h3-retell',
		level: 3,
		kind: 'retell',
		zh: '小明上个月搬家了。新家离学校很近，所以他每天走路去上课。',
		vi: RETELL_VI,
		minChars: 30,
		points: ['搬家', '离学校近', '走路上课']
	},
	{
		id: 'h4-city',
		level: 4,
		kind: 'answer',
		zh: '介绍一下你住的城市。',
		vi: 'Giới thiệu thành phố bạn đang sống.',
		minChars: 50
	},
	{
		id: 'h4-retell',
		level: 4,
		kind: 'retell',
		zh: '很多年轻人喜欢在网上买东西，因为又方便又便宜，但是有时候质量不太好。',
		vi: RETELL_VI,
		minChars: 50,
		points: ['网上买东西', '方便便宜', '质量不好']
	},
	{
		id: 'h5-phone',
		level: 5,
		kind: 'answer',
		zh: '你觉得手机对学生有什么影响？',
		vi: 'Bạn nghĩ điện thoại ảnh hưởng thế nào đến học sinh?',
		minChars: 70
	},
	{
		id: 'h5-retell',
		level: 5,
		kind: 'retell',
		zh: '越来越多的人骑自行车上班，既能锻炼身体，又能减少污染。',
		vi: RETELL_VI,
		minChars: 70,
		points: ['骑车上班', '锻炼身体', '减少污染']
	},
	{
		id: 'h6-balance',
		level: 6,
		kind: 'answer',
		zh: '谈谈你对工作和生活平衡的看法。',
		vi: 'Nói về quan điểm của bạn về cân bằng công việc và cuộc sống.',
		minChars: 90
	},
	{
		id: 'h6-retell',
		level: 6,
		kind: 'retell',
		zh: '研究发现，适当午睡能提高下午的工作效率，但睡得太久反而更累。',
		vi: RETELL_VI,
		minChars: 90,
		points: ['午睡提高效率', '要适当', '太久更累']
	}
];

export const NOI_PROMPTS: Record<string, NoiPrompt> = Object.fromEntries(
	LIST.map((p) => [p.id, p])
);

export const noiPrompts = (level: number) => LIST.filter((p) => p.level === level);
