// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, renderHook, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDraft } from '@/components/content/use-draft';
import { usePaymentPolling } from '@/components/billing/payment-polling';
import { prepareBatch, runBatch } from '@/lib/content/batch';
import { Agenda } from '@/components/ui/workspace-controls';
import { nextRun, frequency } from '@/lib/schedule-preview';
import { platformName } from '@/lib/workspace-labels';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const versions = [
  { id: 'a', platform: 'wechat', content: '原稿', status: 'draft' },
  { id: 'b', platform: 'zhihu', content: '初稿', status: 'draft' },
];
const draft = {
  id: 'doc',
  title: '标题',
  platform: 'wechat',
  platformContents: versions,
  status: 'draft',
  createdAt: '2026-12-16T03:00:00Z',
};
const answer = (data: unknown) => Response.json({ data });
const options = {
  id: draft.id,
  title: draft.title,
  activePlatform: 'wechat',
  currentProjectId: 'proj',
  saving: false,
  setSaving: vi.fn(),
  setError: vi.fn(),
  platformContents: versions,
};
it('提交期间的后续修改仍未保存，旧请求不能覆盖它', async () => {
  let resolve!: (v: Response) => void;
  const request = vi.fn(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  vi.stubGlobal('fetch', request);
  const { result, rerender } = renderHook((content) => useDraft({ ...options, content }), {
    initialProps: '原稿',
  });
  act(() => result.current.init(draft));
  rerender('修改一');
  let saved!: Promise<boolean>;
  act(() => {
    saved = result.current.save();
  });
  rerender('修改二');
  await act(async () => {
    resolve(answer({ ...draft, platformContents: [{ ...versions[0], content: '修改一' }] }));
    expect(await saved).toBe(false);
  });
  expect(result.current.dirty).toBe(true);
  expect(result.current.changes).toEqual(['wechat']);
  rerender('修改一');
  expect(result.current.dirty).toBe(false);
});
it('跨平台保存部分失败时，仅重试未写入的正文', async () => {
  const edited = versions.map((v) => ({ ...v, content: v.content + '更新' }));
  const ok = () => answer({ ...draft, platformContents: edited });
  const request = vi
    .fn()
    .mockResolvedValueOnce(ok())
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(ok());
  vi.stubGlobal('fetch', request);
  const { result } = renderHook(() =>
    useDraft({ ...options, content: '原稿更新', platformContents: edited }),
  );
  act(() => result.current.init(draft));
  await act(async () => {
    expect(await result.current.save()).toBe(false);
  });
  expect(result.current.changes).toEqual(['zhihu']);
  await act(async () => {
    expect(await result.current.save()).toBe(true);
  });
  expect(request.mock.calls.map(([, opt]) => JSON.parse(opt.body).platformContent.platform)).toEqual([
    'wechat',
    'zhihu',
    'zhihu',
  ]);
  expect(result.current.status).toBe('已保存');
});
it('批量发布按平台核对，跳过已发布，区分拒绝与结果未知', async () => {
  const item = {
    ...draft,
    platformContents: [
      ...versions,
      { ...versions[0], id: 'c', status: 'published' },
      { ...versions[1], id: 'd' },
    ],
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(answer(item))
    .mockResolvedValueOnce(answer({ status: 'published' }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockRejectedValueOnce(new Error());
  vi.stubGlobal('fetch', request);
  const job = await prepareBatch('发布', [draft], 'proj', '');
  const result = await runBatch(job, 'proj');
  expect(result.done.map((x) => x.status)).toEqual(['成功', '失败', '跳过', '待核实']);
  expect(result.failed.map((x) => x.pc?.id)).toEqual(['b']);
  expect(request).toHaveBeenCalledTimes(4);
  request.mockResolvedValueOnce(answer({ status: 'published' }));
  await runBatch({ ...job, tasks: result.failed }, 'proj');
  expect(request.mock.calls.at(-1)?.[0]).toBe('/api/publish/b?projectId=proj');
});
it('按整篇稿件删除，接口不支持时不能显示成功', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(answer(draft))
    .mockResolvedValueOnce(new Response(null, { status: 405 }));
  vi.stubGlobal('fetch', request);
  const result = await runBatch(await prepareBatch('删除', [draft], 'p', 'zhihu'), 'p');
  expect(result.failed).toHaveLength(1);
  expect(request.mock.calls.at(-1)).toEqual(['/api/content/doc?projectId=p', { method: 'DELETE' }]);
});
it('连续三次失败后暂停查询，主动恢复，不重复发起支付', async () => {
  vi.useFakeTimers();
  const read = vi.fn().mockResolvedValue(false);
  const { result } = renderHook(() => usePaymentPolling(true, read));
  await act(() => vi.advanceTimersByTimeAsync(7600));
  expect(result.current.pausedAt).toBeInstanceOf(Date);
  await act(() => vi.advanceTimersByTimeAsync(9000));
  expect(read).toHaveBeenCalledTimes(3);
  act(() => result.current.resume());
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(read).toHaveBeenCalledTimes(4);
});
it('日历显示同日全部条目并可进入最后一条', () => {
  const choose = vi.fn();
  const rows = Array.from({ length: 6 }, (_, i) => ({
    ...draft,
    id: String(i),
    title: '内容' + i,
    scheduledAt: draft.createdAt,
  }));
  render(<Agenda month="12月" map={{ 16: rows }} choose={choose} />);
  expect(screen.getAllByRole('button')).toHaveLength(6);
  fireEvent.click(screen.getByText('内容5'));
  expect(choose).toHaveBeenCalledWith(rows[5]);
});
it('按北京时间估算下次运行，跳过当前分钟，拒绝无效输入', () => {
  const at = Date.parse('2026-12-13T01:00:00Z');
  expect(nextRun('0 9 * * 1', at)?.toISOString()).toBe('2026-12-14T01:00:00.000Z');
  expect(nextRun('0 9 1 * *', at)?.toISOString()).toBe('2027-01-01T01:00:00.000Z');
  expect(nextRun('60 24 * * *', at)).toBeFalsy();
  expect(frequency('0 9 * * *')).toBe('每天 09:00');
});
it('兼容平台代码和已有的中文名称', () => {
  expect(platformName('微信公众平台X')).toBe('其他平台');
  expect(platformName('微信公众号')).toBe(platformName('wechat'));
  expect(platformName('toString')).toBe('其他平台');
});
