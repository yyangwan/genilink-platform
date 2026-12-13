import type { PlatformContent as Version } from './edit-content-page';

type PlatformContent = Pick<Version, 'id' | 'platform' | 'status'>;
export type Piece = {
  id: string;
  title: string;
  platform: string;
  platforms?: string[];
  status: string;
  createdAt: string;
  qualityScore?: number | null;
  platformContents?: PlatformContent[];
};
type Task = { d: Piece; pc?: PlatformContent };
export type Job = { type: '发布' | '删除'; tasks: Task[] };
type Outcome = Task & { status: '失败' | '已提交' | '成功' | '跳过' | '待核实'; reason: string };
export type Result = { type: Job['type']; done: Outcome[]; failed: Task[] };

function endpoint(id: string, projectId: string, publish = false) {
  return (
    (publish ? '/api/publish/' : '/api/content/') +
    encodeURIComponent(id) +
    '?projectId=' +
    encodeURIComponent(projectId)
  );
}
export async function prepareBatch(
  type: Job['type'],
  picked: Piece[],
  projectId: string,
  platform: string,
): Promise<Job> {
  const tasks: Task[] = [];
  for (const row of picked) {
    const res = await fetch(endpoint(row.id, projectId), { cache: 'no-store' });
    if (!res.ok) throw Error('read');
    const { data } = (await res.json()) as { data: Piece };
    if (!data || String(data.id) !== String(row.id)) throw Error('mismatch');
    const d = { ...row, ...data, title: data.title || row.title };
    if (type === '删除') {
      tasks.push({ d });
      continue;
    }
    const platforms = (data.platformContents || []).filter(
      (pc) => pc.id && (!platform || pc.platform === platform),
    );
    if (!platforms.length) tasks.push({ d });
    else for (const pc of platforms) tasks.push({ d, pc });
  }
  return { type, tasks };
}
export async function runBatch(job: Job, projectId: string): Promise<Result> {
  const done: Outcome[] = [];
  const handled = new Set<string>();
  for (const task of job.tasks) {
    const { d, pc } = task;
    const publish = job.type === '发布';
    if (
      publish &&
      (!pc ||
        !['draft', 'approved', 'failed', 'partial'].includes(d.status) ||
        !['draft', 'approved', 'failed', 'ready'].includes(pc.status))
    ) {
      done.push({ ...task, status: '跳过', reason: !pc ? '无对应平台稿件' : '当前状态不可发布' });
      continue;
    }
    const target = pc?.id ?? d.id;
    if (handled.has(target)) continue;
    handled.add(target);
    try {
      const res = await fetch(
        endpoint(target, projectId, publish),
        publish
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId }),
            }
          : { method: 'DELETE' },
      );
      if (!res.ok) {
        const uncertain = publish && (res.status >= 500 || res.status === 408);
        done.push({
          ...task,
          status: uncertain ? '待核实' : '失败',
          reason: uncertain
            ? '请先核对平台发布记录'
            : res.status === 403
              ? '无操作权限'
              : res.status === 405
                ? '服务暂不支持此操作'
                : '请求未成功',
        });
        continue;
      }
      if (!publish) {
        if ((await res.json()).success !== true) throw Error();
        done.push({ ...task, status: '成功', reason: '已删除' });
        continue;
      }
      const payload = await res.json();
      const state = payload.data?.status;
      if (payload.error || payload.data?.success === false || state === 'failed')
        done.push({ ...task, status: '失败', reason: '平台返回失败' });
      else if (!state) throw Error();
      else
        done.push({
          ...task,
          status: state === 'published' ? '成功' : '已提交',
          reason: state === 'published' ? '已发布' : '请查看平台进度',
        });
    } catch {
      // A lost response can follow a successful write. Never replay it automatically.
      done.push({ ...task, status: '待核实', reason: '连接中断，请先刷新核实结果' });
    }
  }
  return { type: job.type, done, failed: done.filter((x) => x.status === '失败') };
}
