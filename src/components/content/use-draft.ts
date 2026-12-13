'use client';
import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import type { PlatformContent } from '@/lib/content/edit-content-page';
import { confirmDraftExit } from './draft-exit';

type Snapshot = { title: string; body: Record<string, string> };
interface Options {
  id: string;
  currentProjectId: string | null;
  title: string;
  content: string;
  activePlatform: string;
  platformContents: PlatformContent[];
  saving: boolean;
  setSaving: (value: boolean) => void;
  setError: (error: string | null) => void;
}
export function useDraft({
  id,
  currentProjectId,
  title,
  content,
  activePlatform,
  platformContents,
  saving,
  setSaving,
  setError,
}: Options) {
  const [baseline, setBaseline] = useState<Snapshot | null>(null);
  const [problem, setProblem] = useState('');
  const body: Record<string, string> = Object.fromEntries(
    platformContents.map((pc) => [pc.platform, pc.content ?? '']),
  );
  body[activePlatform] = content;
  const changes = Object.keys(body).filter((key) => baseline && baseline.body[key] !== body[key]);
  const dirty = !!baseline && (changes.length > 0 || title !== baseline.title);
  const snapshot = { title, body };
  const latest = useRef(snapshot);
  useLayoutEffect(() => {
    latest.current = snapshot;
  });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), [id, currentProjectId]);
  function init(data: { title: string; platformContents?: PlatformContent[]; content?: unknown }) {
    setProblem('');
    setBaseline({
      title: data.title ?? '',
      body: data.platformContents?.length
        ? Object.fromEntries(data.platformContents.map((pc) => [pc.platform, pc.content ?? '']))
        : { default: typeof data.content === 'string' ? data.content : '' },
    });
  }
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const link = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (
        !(a instanceof HTMLAnchorElement) ||
        a.target === '_blank' ||
        a.href === location.href ||
        a.download
      )
        return;
      if (!confirmDraftExit()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const protect = (e: Event) => {
      if (!window.confirm('有尚未保存的改动，确定放弃并离开吗？')) e.preventDefault();
    };
    window.addEventListener('genilink:draft-exit', protect);
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', link, true);
    return () => {
      window.removeEventListener('genilink:draft-exit', protect);
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', link, true);
    };
  }, [dirty]);
  async function save() {
    if (!currentProjectId || !baseline || (active.current && !active.current.signal.aborted)) return false;
    if (!title.trim()) {
      setProblem('请先填写稿件标题');
      return false;
    }
    const controller = new AbortController();
    active.current = controller;
    setProblem('');
    setError(null);
    const acknowledged = { ...baseline.body };
    try {
      // The service accepts one platform version per PUT. Acknowledge only successful writes.
      for (const key of changes.length ? changes : [activePlatform]) {
        const payload =
          key === 'default'
            ? { content: body[key] }
            : { platformContent: { platform: key, content: body[key] } };
        const res = await fetch(
          '/api/content/' + encodeURIComponent(id) + '?projectId=' + encodeURIComponent(currentProjectId),
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ title, ...payload }),
          },
        );
        if (!res.ok) throw Error();
        const result = (await res.json()).data;
        const savedBody =
          key === 'default'
            ? result?.content
            : result?.platformContents?.find((p: PlatformContent) => p.platform === key)?.content;
        if (
          String(result?.id) !== String(id) ||
          result.title !== title ||
          ((changes.includes(key) || key !== 'default') && savedBody !== body[key])
        )
          throw Error();
        if (controller.signal.aborted) return false;
        acknowledged[key] = body[key];
        setBaseline({ title, body: { ...acknowledged } });
      }
      const now = latest.current;
      if (now.title !== title || Object.keys(body).some((k) => now.body[k] !== body[k])) {
        setProblem('先前版本已保存，仍有新改动待保存');
        return false;
      }
      return true;
    } catch {
      if (!controller.signal.aborted) setProblem('部分修改尚未保存，当前页面保留了改动。请重试。');
      return false;
    } finally {
      if (active.current === controller) active.current = null;
    }
  }
  async function submit() {
    if (saving) return;
    setSaving(true);
    try {
      await save();
    } finally {
      setSaving(false);
    }
  }
  return {
    init,
    save,
    submit,
    dirty,
    changes,
    problem,
    status: saving ? '正在保存…' : dirty ? '未保存' : '已保存',
  };
}
