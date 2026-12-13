'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useProject } from './project-context';
import { ProjectSelector } from './project-selector';
import { Breadcrumb } from '@/components/ui/breadcrumb';

import { analysisLabels } from '@/lib/workspace-labels';
const PATH_LABELS: Record<string, string> = {
  dashboard: '工作台',
  'quick-checks': '官网快检',
  'link-wechat': '关联微信小程序',
  intelligence: '分析报告',
  operations: '分析运行诊断',
  workflows: '生成进度',
  onboarding: '首次配置',
  upgrade: '订阅升级',
  visibility: '可见性监测',
  'website-analysis': '网站分析',
  audits: '审计记录',
  schedules: '定时任务',
  suggestions: '优化建议',
  trends: '趋势分析',
  compare: '竞品对比',
  insights: '内容洞察',
  strategic: '战略智能',
  content: '智创',
  list: '内容列表',
  new: '新建内容',
  templates: '模板',
  genie: 'AI 助手',
  calendar: '日历',
  'brand-voices': '品牌声音',
  projects: '项目管理',
  settings: '设置',
  brands: '品牌管理',
  prompts: '提示词管理',
  account: '账户',
  billing: '订阅',
  workspace: '工作区',
};

const PATH_PARENT: Record<string, string> = {
  visibility: '智見',
  'website-analysis': '网站评估',
  audits: '智見',
  schedules: '智見',
  suggestions: '智見',
  trends: '智見',
  compare: '智見',
  insights: '智見',
  strategic: '智見',
};

function buildBreadcrumb(pathname: string, query: URLSearchParams): Array<{ label: string; href?: string }> {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return [{ label: '智链' }];

  const items: Array<{ label: string; href?: string }> = [{ label: '智链', href: '/dashboard' }];
  const mainSegment = segments[0];
  const parent = PATH_PARENT[mainSegment];
  const detail = (label: string, href: string, title: string) => [
    ...items,
    { label, href },
    { label: title },
  ];
  if (pathname === '/intelligence')
    return [...items, { label: analysisLabels[query.get('view') || 'overview'] || '分析报告' }];
  if (segments[0] === 'content' && segments[2] === 'edit')
    return detail('内容列表', '/content/list?' + query.toString(), '编辑内容');
  if (segments[0] === 'content' && segments[1] === 'workflows') return detail('智創', '/content', '生成进度');
  if (segments[0] === 'audits' && segments.length > 1) return detail('审计记录', '/audits', '审计报告');
  if (segments[0] === 'quick-checks' && segments.length > 1)
    return detail('官网快检', '/quick-checks', segments[1] === 'link-wechat' ? '关联微信小程序' : '快检报告');
  if (segments[0] === 'settings' && segments[2] === 'pay')
    return detail('订阅', '/settings/billing', '订单支付');
  if (pathname === '/content/insights') return detail('智創', '/content', '内容洞察');
  if (pathname === '/content/settings') return detail('智創', '/content', '平台配置');

  if (parent) {
    items.push({ label: parent });
  }

  const label = PATH_LABELS[mainSegment] || mainSegment;
  const isLast = segments.length <= 1;
  items.push({ label, href: isLast ? undefined : `/${mainSegment}` });

  if (segments.length > 1) {
    const subLabel = PATH_LABELS[segments[1]] || segments[1];
    items.push({ label: subLabel });
  }

  return items;
}

const related: Record<string, [string, string][]> = {
  dashboard: [
    ['审计记录', '/audits'],
    ['定时任务', '/schedules'],
  ],
  visibility: [
    ['提示词', '/settings/prompts'],
    ['定时任务', '/schedules'],
    ['审计记录', '/audits'],
  ],
  overview: [
    ['审计记录', '/audits'],
    ['分析运行诊断', '/intelligence/operations'],
  ],
  entities: [
    ['品牌管理', '/brands'],
    ['项目管理', '/projects'],
  ],
  platforms: [
    ['审计记录', '/audits'],
    ['提示词', '/settings/prompts'],
  ],
  sources: [
    ['已批准事实', '/intelligence?view=facts'],
    ['网站分析', '/website-analysis'],
  ],
  evidence: [['已批准事实', '/intelligence?view=facts']],
  actions: [
    ['已批准事实', '/intelligence?view=facts'],
    ['内容列表', '/content/list'],
  ],
  drafts: [
    ['已批准事实', '/intelligence?view=facts'],
    ['新建内容', '/content/new'],
  ],
  measurements: [
    ['审计记录', '/audits'],
    ['定时任务', '/schedules'],
  ],
};

export function ContextBar() {
  const pathname = usePathname();
  const query = useSearchParams();
  const { currentProjectId } = useProject();
  const view = pathname === '/intelligence' ? query.get('view') || 'overview' : pathname.slice(1);
  const shortcuts = related[view];
  function href(url: string) {
    const [path, search] = url.split('?');
    const params = new URLSearchParams(search);
    if (currentProjectId && path !== '/projects') params.set('project', currentProjectId);
    if (path === '/intelligence' && (!query.get('project') || query.get('project') === currentProjectId)) {
      for (const key of ['auditId', 'runId', 'ownTarget', 'compareTarget']) {
        const value = query.get(key);
        if (value) params.set(key, value);
      }
    }
    return path + (params.size ? '?' + params : '');
  }

  // Hide on project management pages
  if (pathname === '/projects' || pathname.startsWith('/projects/')) {
    return null;
  }

  const breadcrumbItems = buildBreadcrumb(pathname, query);

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 'var(--z-sidebar)',
        height: 40,
        background: 'var(--bg-card)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 var(--space-lg)',
        gap: 'var(--space-sm)',
      }}
    >
      <ProjectSelector />
      <div style={{ marginLeft: 'var(--space-xs)' }}>
        <Breadcrumb items={breadcrumbItems} />
      </div>
      {Array.isArray(shortcuts) && (
        <nav className="related-links" aria-label="关联页面">
          {shortcuts.map(([label, url]) => (
            <Link key={url} href={href(url)}>
              {label} <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
