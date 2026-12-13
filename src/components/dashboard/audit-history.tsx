'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSectionFetch } from './use-section-fetch';
import { formatDateInTimeZone } from '@/lib/time';
import { intelligenceUrl } from '@/lib/visibility/analysis-scope';
import { auditApi, type AuditScoreReport } from '@/lib/visibility/v4-audit';
import type { AuditListItem } from '@/types/visibility';

function Reading({ report, label }: { report: AuditScoreReport; label: string }) {
  const { value, coverage } = report.score;
  return (
    <div className="history-reading">
      <span>
        {label} · #{report.audit_id}
      </span>
      <progress value={value ?? 0} max="100" aria-label={label + '品牌可见性'} />
      <strong>{value == null ? '暂无评分' : value + ' / 100'}</strong>
      {coverage && (
        <small>
          {coverage.scored} / {coverage.planned} 个样本 · {coverage.scored_platforms} /{' '}
          {coverage.planned_platforms} 个平台
        </small>
      )}
    </div>
  );
}

function HistoryPicker({ projectId, current }: { projectId: string; current: AuditScoreReport | null }) {
  const [id, select] = useState('');
  const history = useSectionFetch<AuditListItem[]>(
    '/api/integration/audits?' + new URLSearchParams({ projectId }),
  );
  const rows = Array.isArray(history.data)
    ? history.data.filter((r) => String(r.id) !== current?.audit_id)
    : [];
  const selected = rows.some((r) => String(r.id) === id) ? id : '';
  const selection = current?.own_target_id ? { ownTarget: current.own_target_id } : undefined;
  const past = useSectionFetch<AuditScoreReport>(
    selected ? auditApi('visibilityScore', projectId, selected, selection) : null,
  );
  const report = past.data?.audit_id === selected && past.data.status === 'published' ? past.data : null;
  if (history.loading) return <p role="status">正在读取历史审计…</p>;
  if (history.error || history.locked)
    return (
      <p role="alert">
        历史审计暂不可用。
        <button type="button" onClick={history.refetch}>
          重试
        </button>
      </p>
    );
  if (!rows.length) return <p>暂无其他审计记录</p>;
  const href = intelligenceUrl('', projectId, {
    view: 'overview',
    auditId: selected,
    ownTarget: current?.own_target_id || null,
  });
  return (
    <>
      <div className="history-picker">
        <select value={selected} aria-label="历史审计" onChange={(e) => select(e.target.value)}>
          <option value="">选择历史审计</option>
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              #{row.id} · {row.started_at ? formatDateInTimeZone(row.started_at) : '时间待确认'}
            </option>
          ))}
        </select>
        {selected && (
          <Link className="workbench-link" href={href}>
            打开这次分析报告 ↗
          </Link>
        )}
      </div>
      {selected &&
        (past.loading ? (
          <p role="status">正在读取对应评分…</p>
        ) : !report ? (
          <p>
            该审计暂无可读取的同品牌评分。
            {past.error && (
              <button type="button" onClick={past.refetch}>
                重试
              </button>
            )}
          </p>
        ) : (
          <>
            {current && <Reading label="当前报告" report={current} />}
            <Reading label="历史报告" report={report} />
            <p className="workbench-note">
              {current?.rule_version && current.rule_version !== report.rule_version ? '评分版本不同。' : ''}
              跨期问题与采集条件可能不同，分数仅供核对。请在效果复测中比较同题样本。
            </p>
          </>
        ))}
    </>
  );
}

export function AuditHistory(props: { projectId: string; current: AuditScoreReport | null }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="workbench-history" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>历史审计与评分对照</summary>
      {open && <HistoryPicker {...props} />}
    </details>
  );
}
