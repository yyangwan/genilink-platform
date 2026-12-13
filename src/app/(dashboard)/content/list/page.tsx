'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Plus, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { Heading, Status, Feedback, Modal } from '@/components/ui/workspace-controls';
import { states, platformName } from '@/lib/workspace-labels';
import { useSectionFetch } from '@/components/dashboard/use-section-fetch';
import { useProject } from '@/components/project/project-context';
import { SubscriptionRequiredState } from '@/components/billing/subscription-required-state';
import { formatDateInTimeZone } from '@/lib/time';
import { useSearchParams } from 'next/navigation';
import { prepareBatch, runBatch, type Job, type Result, type Piece } from '@/lib/content/batch';

type Filter = { q: string; platform: string; status: string; page: number };
const format = (v: string) => formatDateInTimeZone(v, { includeYear: false });
function SearchBox({ name, value, update }: { name: string; value: string; update: (q: string) => void }) {
  return (
    <label className="u-search">
      <Search size={16} />
      <input
        type="search"
        aria-label={name}
        value={value}
        placeholder={name}
        onChange={(e) => update(e.target.value)}
      />
    </label>
  );
}
function Pager({
  current,
  count,
  update,
}: {
  current: number;
  count: number;
  update: (p: Partial<Filter>) => void;
}) {
  if (count <= 1) return null;
  return (
    <div className="u-actions u-pager">
      <button disabled={current <= 1} onClick={() => update({ page: current - 1 })}>
        <ChevronLeft size={14} />
        上一页
      </button>
      <span>
        {current} / {count}
      </span>
      <button disabled={current >= count} onClick={() => update({ page: current + 1 })}>
        下一页
        <ChevronRight size={14} />
      </button>
    </div>
  );
}
function ContentList({ projectId }: { projectId: string }) {
  const search = useSearchParams();
  const f: Filter = {
    q: search.get('q') || '',
    platform: search.get('platform') || '',
    status: search.get('status') || '',
    page: Number(search.get('page')) || 1,
  };
  const update = (patch: Partial<Filter>) => {
    const next = { ...f, page: 1, ...patch },
      params = new URLSearchParams(search.toString());
    for (const [key, value] of Object.entries(next)) {
      if (!value || (key === 'page' && value === 1)) params.delete(key);
      else params.set(key, String(value));
    }
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  };
  const { data, locked, loading, error, refetch } = useSectionFetch<{
    data: { items: Piece[]; total: number };
  }>('/api/content?projectId=' + encodeURIComponent(projectId));
  const docs = (data?.data?.items ?? []).map((x) => ({
    ...x,
    title: x.title || '无标题',
    platformContents: x.platformContents?.length
      ? x.platformContents
      : (x.platforms || [x.platform])
          .filter(Boolean)
          .map((platform) => ({ platform, id: '', status: x.status })),
  }));
  const [selected, pick] = useState<string[]>([]),
    [job, queue] = useState<Job | null>(null),
    [results, report] = useState<Result | null>(null),
    [busy, wait] = useState(false),
    [problem, fail] = useState('');
  const rows = docs.filter(
    (d) =>
      (!f.status || d.status === f.status) &&
      d.title.toLowerCase().includes(f.q.trim().toLowerCase()) &&
      (!f.platform || d.platformContents.some((c) => c.platform === f.platform)),
  );
  const count = Math.ceil(rows.length / 10),
    current = Math.max(1, Math.min(f.page, count)),
    items = rows.slice((current - 1) * 10, current * 10);
  function filter(patch: Partial<Filter>) {
    update(patch);
    pick([]);
    report(null);
  }
  const picked = items.filter((d) => selected.includes(d.id));
  const channels = (d: Piece) =>
    d.platformContents?.map((pc) => platformName(pc.platform)).join('、') || '未指定';
  async function prepare(type: Job['type']) {
    if (busy) return;
    wait(true);
    fail('');
    report(null);
    try {
      queue(await prepareBatch(type, picked, projectId, f.platform));
    } catch {
      fail('无法核对选中的稿件和平台，请刷新后重试。未提交操作。');
    } finally {
      wait(false);
    }
  }
  async function execute() {
    if (!job || busy) return;
    wait(true);
    try {
      const result = await runBatch(job, projectId);
      report(result);
      pick([...new Set(result.failed.map((x) => x.d.id))]);
      queue(null);
      refetch();
    } finally {
      wait(false);
    }
  }
  if (locked) return <SubscriptionRequiredState feature="内容管理" className="py-4" />;
  if (error && !results)
    return (
      <Feedback error>
        读取内容失败 <button onClick={refetch}>重新加载</button>
      </Feedback>
    );
  return (
    <div className="u">
      <Heading
        title="内容列表"
        sub={'共 ' + (data?.data?.total ?? docs.length) + ' 篇稿件 · 管理各平台内容与发布进度'}
      >
        <Link className="primary" href="/content/new">
          <Plus size={16} />
          新建内容
        </Link>
      </Heading>
      <fieldset className="u-card min-w-0" disabled={busy || loading}>
        {problem && <Feedback error>{problem}</Feedback>}
        {(busy || loading) && (
          <p className="u-pad" role="status">
            {busy ? '正在核对操作结果…' : '正在加载稿件…'}
          </p>
        )}
        <div className="u-row u-pad">
          <SearchBox name="搜索标题" value={f.q} update={(q) => filter({ q })} />
          <div className="u-actions">
            <select
              aria-label="发布平台"
              value={f.platform}
              onChange={(e) => filter({ platform: e.target.value })}
            >
              <option value="">全部平台</option>
              {[...new Set(docs.flatMap((d) => d.platformContents.map((x) => x.platform)))].map((p) => (
                <option key={p} value={p}>
                  {platformName(p)}
                </option>
              ))}
            </select>
            <Link href="/content/calendar">
              <CalendarDays size={15} />
              内容日历
            </Link>
          </div>
        </div>
        <div className="u-tabs">
          {['', 'draft', 'scheduled', 'published', 'failed'].map((k) => (
            <button key={k} aria-pressed={f.status === k} onClick={() => filter({ status: k })}>
              {states[k] || '全部状态'} <small>{docs.filter((x) => !k || x.status === k).length}</small>
            </button>
          ))}
          <select aria-label="更多状态" value={f.status} onChange={(e) => filter({ status: e.target.value })}>
            <option value="">更多状态</option>
            {Object.entries(states).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {results && (
          <div className="u-pad u-result" role="status">
            <div className="u-row">
              <strong>批量{results.type}结果</strong>
              <button className="u-icon" onClick={() => report(null)}>
                收起
              </button>
            </div>
            {results.done.map(({ d, pc, status, reason }, i) => (
              <div key={i} className="u-row">
                <span>
                  {d.title} · {pc ? platformName(pc.platform) : channels(d)}
                </span>
                <Status
                  code={
                    status === '失败'
                      ? 'failed'
                      : status === '成功'
                        ? 'published'
                        : status === '待核实'
                          ? 'scheduled'
                          : 'draft'
                  }
                >
                  {status} {reason}
                </Status>
              </div>
            ))}
            {results.failed.length > 0 && (
              <button
                className="primary"
                onClick={() => queue({ type: results.type, tasks: results.failed })}
              >
                仅重试失败项（{results.failed.length}）
              </button>
            )}
          </div>
        )}
        {picked.length > 0 && (
          <div className="u-row u-bar">
            <strong>已选 {picked.length} 篇</strong>
            <div className="u-actions">
              <button onClick={() => pick([])}>取消选择</button>
              <button onClick={() => prepare('删除')} className="danger">
                批量删除
              </button>
              <button onClick={() => prepare('发布')} className="primary">
                批量发布
              </button>
            </div>
          </div>
        )}
        <div className="u-doc u-columns">
          <input
            type="checkbox"
            aria-label="全选当前页"
            checked={!!items.length && picked.length === items.length}
            disabled={!items.length}
            onChange={(e) => {
              report(null);
              pick(e.target.checked ? items.map((d) => d.id) : []);
            }}
          />
          <span>稿件标题</span>
          <span>状态</span>
          <span>发布平台</span>
          <span>质量分</span>
          <span>创建时间</span>
          <span>操作</span>
        </div>
        {items.map((d) => (
          <div key={d.id} className={'u-doc ' + (selected.includes(d.id) ? 'chosen' : '')}>
            <input
              type="checkbox"
              aria-label={'选择' + d.title}
              checked={selected.includes(d.id)}
              onChange={(e) => {
                report(null);
                pick(e.target.checked ? [...selected, d.id] : selected.filter((id) => id !== d.id));
              }}
            />
            <Link className="u-title" href={'/content/' + d.id + '/edit?' + search.toString()}>
              {d.title}
            </Link>
            <Status code={d.status} />
            <small>{channels(d)}</small>
            <span className="score">{d.qualityScore ?? '—'}</span>
            <small>{format(d.createdAt)}</small>
            <Link href={'/content/' + d.id + '/edit?' + search.toString()}>编辑</Link>
          </div>
        ))}
        {!loading && !items.length && (
          <div className="u-empty">
            没有符合条件的稿件{' '}
            <button onClick={() => filter({ status: '', q: '', platform: '' })}>清空筛选</button>
          </div>
        )}
        <Pager current={current} count={count} update={filter} />
      </fieldset>
      {job && (
        <Modal
          title={'确认批量' + job.type}
          onClose={() => {
            if (!busy) queue(null);
          }}
        >
          <p>
            {job.type === '删除'
              ? '将删除整篇稿件及以下平台版本，删除后无法恢复。'
              : '逐项核对稿件与目标平台。已发布、排期中及审核中的内容会跳过。'}
          </p>
          {busy && <p role="status">正在提交，请稍候…</p>}
          {job.tasks.map(({ d, pc }, i) => (
            <div className="u-item" key={i}>
              <b>{d.title}</b>
              <small>
                {pc ? platformName(pc.platform) : channels(d)} ·{' '}
                {states[pc?.status || d.status] || '状态待核实'}
              </small>
            </div>
          ))}
          <div className="u-actions end">
            <button
              onClick={() => {
                if (!busy) queue(null);
              }}
            >
              取消
            </button>
            <button className={job.type === '删除' ? 'danger' : 'primary'} disabled={busy} onClick={execute}>
              确认{job.type}（{job.tasks.length} 项）
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function CurrentList() {
  const { currentProjectId, loading } = useProject();
  return currentProjectId ? (
    <ContentList key={currentProjectId} projectId={currentProjectId} />
  ) : (
    <p>{loading ? '加载中…' : '请先选择项目'}</p>
  );
}
export default function ContentListPage() {
  return (
    <Suspense fallback={<p>读取稿件…</p>}>
      <CurrentList />
    </Suspense>
  );
}
