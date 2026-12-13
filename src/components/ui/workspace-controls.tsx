'use client';
import { useRef, useEffect, type ReactNode } from 'react';
import { X, AlertCircle, CircleCheck, ChevronRight } from 'lucide-react';
import { states, platformName } from '@/lib/workspace-labels';
export function Status({ code, children }: { code: string; children?: ReactNode }) {
  return <span className={'u-status ' + code}>{children || states[code] || '待确认'}</span>;
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="u-modal u"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="u-pad">
        <div className="u-row">
          <h2>{title}</h2>
          <button className="u-icon" aria-label="关闭" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Heading({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <header className="u-row">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </header>
  );
}
export function Feedback({ error, children }: { error?: boolean; children: ReactNode }) {
  return (
    <div className={'u-feedback' + (error ? ' bad' : '')} role={error ? 'alert' : 'status'}>
      {error ? <AlertCircle size={17} /> : <CircleCheck size={17} />}
      <div>{children}</div>
    </div>
  );
}
export function Agenda<
  T extends {
    title: string;
    scheduledAt: string;
    id: string;
    platform: string;
    platforms?: string[];
    status: string;
  },
>({
  month,
  map,
  choose,
  day,
  close = () => {},
}: {
  month: string;
  map: Record<number, T[]>;
  choose: (item: T) => void;
  day?: number;
  close?: () => void;
}) {
  const days = day ? [day] : Object.keys(map).map(Number);
  const list = (
    <div className="u-agenda">
      {!days.length && <p>本月暂无符合条件的日程</p>}
      {days.map((d) => (
        <div key={d}>
          {!day && (
            <h3>
              {month}
              {d}日
            </h3>
          )}
          {!map[d]?.length && <p>当天暂无发布安排</p>}
          {map[d]?.map((item) => (
            <button className="u-entry" key={item.id} onClick={() => choose(item)}>
              <b>
                {new Date(item.scheduledAt).toLocaleTimeString('zh-CN', {
                  timeZone: 'Asia/Shanghai',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </b>
              <span>
                <strong>{item.title}</strong>
                <small>{item.platforms?.map(platformName).join(' · ') || platformName(item.platform)}</small>
              </span>
              <Status code={item.status} />
              <ChevronRight size={15} />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
  return day ? (
    <Modal title={month + day + '日 · 共有 ' + (map[day]?.length || 0) + ' 项'} onClose={close}>
      <p>北京时间 · 选择稿件可编辑或调整排期</p>
      {list}
    </Modal>
  ) : (
    <div className="u u-mobile-days">{list}</div>
  );
}
