export const platformNames: Record<string, string> = {
  wechat: '微信公众号',
  zhihu: '知乎',
  douyin: '抖音',
  weibo: '微博',
  xiaohongshu: '小红书',
  toutiao: '今日头条',
  wechat_mp: '微信公众号',
  wechat_official: '微信公众号',
};
export function platformName(p?: string) {
  if (!p) return '其他平台';
  if (Object.values(platformNames).includes(p)) return p;
  return Object.hasOwn(platformNames, p) ? platformNames[p] : '其他平台';
}
export const templateType = (t?: string) =>
  (
    ({
      guide: '指南',
      blog: '博客文章',
      social: '社交媒体',
      product: '产品描述',
      ad: '广告文案',
      email: '邮件营销',
    }) as Record<string, string>
  )[t || ''] || (/^[\u4e00-\u9fff]/.test(t || '') ? t! : '其他');
export const leadStates: Record<string, string> = {
  new: '新线索',
  qualified: '已确认',
  contacted: '已联系',
  proposal: '方案中',
  won: '已成交',
  lost: '已流失',
};
export const leadType = (k: string) =>
  k === 'partner' ? '代理商合作' : k === 'enterprise' ? '企业服务' : '业务咨询';
export const states: Record<string, string> = {
  draft: '草稿',
  generating: '生成中',
  review: '审核中',
  approved: '已审核',
  scheduled: '已排期',
  publishing: '发布中',
  published: '已发布',
  partial: '部分发布',
  failed: '发布失败',
  archived: '已归档',
  processing: '处理中',
};

export const analysisLabels: Record<string, string> = {
  overview: '分析报告',
  entities: '品牌竞争分析',
  platforms: 'AI 平台对比',
  sources: '引用来源库',
  evidence: '观点与证据',
  actions: '优化行动',
  drafts: '内容创作',
  measurements: '效果复测',
  facts: '已批准事实',
};
