'use client';
import { Suspense, useState } from 'react';
import { Clock, Play, Pause, Trash2, Plus } from 'lucide-react';
import { Heading, Status, Modal, Feedback } from '@/components/ui/workspace-controls';
import { useSectionFetch } from '@/components/dashboard/use-section-fetch';
import { cycles, nextRun, frequency } from '@/lib/schedule-preview';
import { useProject } from '@/components/project/project-context';
import { PageHeader } from '@/components/ui/page-header';
import { DiagnosticChecklist, type DiagnosticItem } from '@/components/ui/diagnostic-checklist';
import { formatDateInTimeZone } from '@/lib/time';
import type { Schedule } from '@/types/visibility';
const format = (v: Date | string | null | undefined) =>
  v ? formatDateInTimeZone(typeof v === 'string' ? v : v.toISOString(), { includeYear: false }) : '等待调度';
type Operation = { type: '创建'; task?: undefined } | { type: '暂停' | '恢复' | '删除'; task: Schedule };

function SchedulesContent() {
  const { currentProjectId, currentProject, loading, openWizard, projects } = useProject();
  if (!loading && !currentProjectId) {
    const diagnosticItems: DiagnosticItem[] = [
      {
        id: 'project',
        label: '创建项目',
        status: projects.length === 0 ? 'incomplete' : 'complete',
        actionLabel: '创建',
        onAction: () => openWizard(),
      },
      {
        id: 'product',
        label: '完善产品信息',
        status: currentProject?.productName ? 'complete' : 'incomplete',
      },
    ];

    return (
      <div className="space-y-6">
        <PageHeader title="定时任务" subtitle="管理自动化可见性分析计划" />
        <DiagnosticChecklist items={diagnosticItems} title="准备工作" />
      </div>
    );
  }
  return currentProjectId ? <Plans key={currentProjectId} projectId={currentProjectId} /> : <p>正在加载…</p>;
}
function Plans({ projectId }: { projectId: string }) {
  const url = '/api/integration/schedules';
  const query = '?projectId=' + encodeURIComponent(projectId);
  const {
    data,
    loading,
    error: fetchError,
    locked,
    refetch,
  } = useSectionFetch<Schedule[] | { schedules: Schedule[] }>(url + query);
  const schedules = (Array.isArray(data) ? data : data?.schedules || []).filter(
    (s) => s.project_id == null || String(s.project_id) === projectId,
  );
  const [job, open] = useState<Operation | null>(null),
    [cron, set] = useState('0 9 * * *'),
    [error, fail] = useState(''),
    [feedback, note] = useState(''),
    [busy, wait] = useState(false);
  const next = nextRun(cron);
  function ask(type: Operation['type'], task?: Schedule) {
    fail('');
    note('');
    if (type === '创建') {
      set('0 9 * * *');
      open({ type });
    } else if (task) open({ type, task });
  }
  async function apply() {
    if (!job || busy) return;
    wait(true);
    fail('');
    const { type, task } = job;
    try {
      const res = await fetch(task ? url + '/' + task.id + query : url, {
        method: type === '创建' ? 'POST' : type === '删除' ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:
          type === '删除'
            ? undefined
            : JSON.stringify(
                type === '创建'
                  ? { projectId, cron_expression: cron.trim() }
                  : { is_active: type === '恢复' },
              ),
      });
      if (!res.ok) {
        fail(
          res.status === 402
            ? '定时任务已达套餐上限。'
            : res.status === 403
              ? '缺少操作权限，请联系管理员。'
              : '操作未完成，请核对后重试。',
        );
        return;
      }
      open(null);
      note('已' + type + '定时任务');
      refetch();
    } catch {
      fail('连接中断，结果尚未确认。请先刷新任务列表。');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="u">
      <Heading title="定时任务" sub="自动执行可见性分析 · 北京时间（UTC+8）">
        <button className="primary" onClick={() => ask('创建')}>
          <Plus size={16} />
          创建定时任务
        </button>
      </Heading>
      {feedback && <Feedback>{feedback}</Feedback>}
      {loading ? (
        <p role="status">加载中…</p>
      ) : fetchError || locked ? (
        <Feedback error>
          无法读取定时任务，请核对当前项目与权限。<button onClick={refetch}>重新加载</button>
        </Feedback>
      ) : (
        <div className="u-card">
          <div className="u-task u-columns">
            <span>执行周期</span>
            <span>状态</span>
            <span>上次运行</span>
            <span>下次运行</span>
            <span>操作</span>
          </div>
          {!schedules.length && <div className="u-empty">暂无计划，创建任务后可查看下次执行时间。</div>}
          {schedules.map((t) => (
            <div className="u-task" key={t.id}>
              <div>
                <strong className="u-inline">
                  <Clock size={15} />
                  {frequency(t.cron_expression)}
                </strong>
                <details>
                  <summary>高级设置</summary>
                  <small>Cron　{t.cron_expression}</small>
                </details>
              </div>
              <Status code={t.is_active ? 'published' : 'draft'}>{t.is_active ? '运行中' : '已暂停'}</Status>
              <span>
                <small>上次运行</small>
                {t.last_run_at ? format(t.last_run_at) : '尚未运行'}
              </span>
              <span>
                <small>下次运行</small>
                {t.is_active ? format(t.next_run_at) : '已暂停'}
              </span>
              <div className="u-actions">
                <button onClick={() => ask(t.is_active ? '暂停' : '恢复', t)}>
                  {t.is_active ? <Pause size={13} /> : <Play size={13} />}
                  {t.is_active ? '暂停' : '恢复'}
                </button>
                <button className="danger" onClick={() => ask('删除', t)}>
                  <Trash2 size={14} />
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {job && (
        <Modal
          title={job.type + '定时任务'}
          onClose={() => {
            if (!busy) open(null);
          }}
        >
          {job.type === '创建' ? (
            <>
              <p>选择周期，时间按北京时间计算。</p>
              <div className="u-tabs">
                {Object.entries(cycles).map(([key, label]) => (
                  <button key={key} aria-pressed={cron.endsWith(' ' + key)} onClick={() => set('0 9 ' + key)}>
                    {label}
                  </button>
                ))}
              </div>
              {frequency(cron) !== '自定义周期' && next && (
                <label className="u-row">
                  执行时间
                  <input
                    type="time"
                    aria-label="执行时间"
                    value={frequency(cron).slice(-5)}
                    onChange={(e) => {
                      if (e.target.value)
                        set(
                          e.target.value.split(':').reverse().map(Number).join(' ') +
                            ' ' +
                            cron.trim().split(/\s+/).slice(2).join(' '),
                        );
                    }}
                  />
                </label>
              )}
              <details>
                <summary>高级设置</summary>
                <label className="u-stack">
                  Cron 表达式
                  <input value={cron} onChange={(e) => set(e.target.value)} />
                </label>
                <p>分钟、小时、日、月、星期。示例 0 9 * * 1</p>
              </details>
              {next ? (
                <Feedback>预计下次运行　{format(next)} · 北京时间</Feedback>
              ) : (
                <Feedback error>请检查五段表达式和可执行日期。</Feedback>
              )}
            </>
          ) : (
            <>
              <div className="u-item">
                <strong>{frequency(job.task.cron_expression)}</strong>
                <small>北京时间 · #{job.task.id}</small>
              </div>
              <p>
                {job.type === '删除'
                  ? '删除后将不再执行，历史审计记录保留。'
                  : job.type === '暂停'
                    ? '暂停后可随时恢复执行。'
                    : '下次运行　' + format(nextRun(job.task.cron_expression))}
              </p>
            </>
          )}
          {error && <Feedback error>{error}</Feedback>}
          <div className="u-actions end">
            <button
              onClick={() => {
                if (!busy) open(null);
              }}
            >
              取消
            </button>
            <button
              className={job.type === '删除' ? 'danger' : 'primary'}
              disabled={busy || (job.type === '创建' && !next)}
              onClick={apply}
            >
              {error ? '重试' : '确认' + job.type}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
export default function SchedulesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div
            className="h-10 w-48 rounded animate-skeleton-pulse"
            style={{ background: 'var(--bg-hover)' }}
          />
          <div className="h-20 rounded-xl animate-skeleton-pulse" style={{ background: 'var(--bg-hover)' }} />
          <div className="h-48 rounded-xl animate-skeleton-pulse" style={{ background: 'var(--bg-hover)' }} />
        </div>
      }
    >
      <SchedulesContent />
    </Suspense>
  );
}
