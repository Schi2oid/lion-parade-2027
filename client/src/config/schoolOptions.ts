/**
 * 抽奖报名「学院」下拉选项。
 *
 * 晚会由信息科学技术学院主办，信科放在首位，其余按学部/大类大致归并。
 * 名单之外的院系走「其他」+ 手动填写，避免名单不全挡住报名；
 * 服务端只做长度与字符校验，所以自填值同样能入库统计。
 */
export const SCHOOL_OTHER = '其他';

export const SCHOOL_OPTIONS: readonly string[] = [
  '信息科学技术学院',
  '数学科学学院',
  '物理学院',
  '化学与分子工程学院',
  '生命科学学院',
  '城市与环境学院',
  '地球与空间科学学院',
  '心理与认知科学学院',
  '工学院',
  '材料科学与工程学院',
  '环境科学与工程学院',
  '计算机学院',
  '电子学院',
  '智能学院',
  '软件与微电子学院',
  '未来技术学院',
  '元培学院',
  '中国语言文学系',
  '历史学系',
  '哲学系',
  '国际关系学院',
  '经济学院',
  '光华管理学院',
  '法学院',
  '新闻与传播学院',
  '外国语学院',
  '政府管理学院',
  '艺术学院',
  '教育学院',
  '医学部',
  SCHOOL_OTHER,
];

/** 已存的学院名还原成「下拉选中项 + 自填内容」，便于再次编辑 */
export function resolveSchoolOption(value: string | null | undefined): {
  option: string;
  custom: string;
} {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return { option: '', custom: '' };
  if (SCHOOL_OPTIONS.includes(trimmed)) return { option: trimmed, custom: '' };
  return { option: SCHOOL_OTHER, custom: trimmed };
}
