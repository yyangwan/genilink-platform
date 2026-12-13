import { leadStates, leadType } from '@/lib/workspace-labels';
import type { Prisma } from '@/generated/prisma/client';
import { formatDateInTimeZone } from '@/lib/time';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { OpsAuthorizationError, requireOps } from '@/lib/auth/ops';
import { prisma } from '@/lib/db';

export default async function OpsLeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await requireOps();
  } catch (error) {
    if (error instanceof OpsAuthorizationError) {
      if (error.status === 401) redirect('/auth/login?callbackUrl=%2Fops%2Fleads');
      notFound();
    }
    throw error;
  }

  const input = await searchParams;
  const q = typeof input.q === 'string' ? input.q.trim().slice(0, 100) : '';
  const status =
    typeof input.status === 'string' && Object.hasOwn(leadStates, input.status) ? input.status : '';
  const order = input.order === 'score' || input.order === 'old' ? input.order : 'recent';
  const where: Prisma.MarketingLeadWhereInput = {
    ...(status ? { status } : {}),
    ...(q ? { companyName: { contains: q, mode: 'insensitive' } } : {}),
  };
  const total = await prisma.marketingLead.count({ where });
  const pages = Math.max(1, Math.ceil(total / 10));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(input.page) || 1)));
  const leads = await prisma.marketingLead.findMany({
    where,
    select: {
      id: true,
      companyName: true,
      status: true,
      kind: true,
      score: true,
      grade: true,
      createdAt: true,
    },
    orderBy:
      order === 'score'
        ? [{ score: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
        : [{ createdAt: order === 'old' ? 'asc' : 'desc' }, { id: 'desc' }],
    take: 10,
    skip: 10 * (page - 1),
  });
  const params = (n: number) => new URLSearchParams({ q, status, order, page: String(n) }).toString();
  return (
    <main className="u u-ops">
      <header className="u-row">
        <div>
          <h1>合作线索</h1>
          <p>共 {total} 条 · 按提交时间或评分查看</p>
        </div>
        <Link href="/ops/conversion">查看获客转化</Link>
      </header>
      <div className="u-card">
        <form className="u-row u-pad" action="/ops/leads" key={params(page)}>
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={q}
            placeholder="搜索公司名称"
            aria-label="公司名称"
          />
          <div className="u-actions">
            <select name="status" defaultValue={status} aria-label="跟进状态">
              <option value="">全部状态</option>
              {Object.entries(leadStates).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select name="order" defaultValue={order} aria-label="排序">
              <option value="recent">最新提交</option>
              <option value="old">最早提交</option>
              <option value="score">评分优先</option>
            </select>
            <button className="primary">查询</button>
            <Link href="/ops/leads">重置</Link>
          </div>
        </form>
        <div className="u-lead u-columns">
          <span>公司</span>
          <span>类型</span>
          <span>评级</span>
          <span>跟进状态</span>
          <span>提交时间</span>
        </div>
        {leads.map((x) => (
          <div key={x.id} className="u-lead">
            <Link className="u-title" href={'/ops/leads/' + x.id + '?' + params(page)}>
              {x.companyName}
            </Link>
            <span>{leadType(x.kind)}</span>
            <span>
              {x.grade} · {x.score} 分
            </span>
            <span className={'u-status ' + x.status}>{leadStates[x.status] || '待确认'}</span>
            <small>{formatDateInTimeZone(x.createdAt.toISOString())}</small>
          </div>
        ))}
        {!leads.length && <p className="u-empty">没有匹配的公司，请调整筛选条件。</p>}
        {pages > 1 && (
          <nav className="u-actions u-pager">
            {page > 1 && <Link href={'?' + params(page - 1)}>上一页</Link>}
            {page} / {pages}
            {page < pages && <Link href={'?' + params(page + 1)}>下一页</Link>}
          </nav>
        )}
      </div>
    </main>
  );
}
