'use client';
import { useEffect, useState } from 'react';

// Polling may read the existing order only. Resuming must never start another payment.
export function usePaymentPolling(enabled: boolean, read: (signal: AbortSignal) => Promise<boolean>) {
  const [pausedAt, pause] = useState<Date | null>(null);
  const [attempt, restart] = useState(0);
  useEffect(() => {
    if (!enabled || pausedAt) return;
    const controller = new AbortController();
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function run() {
      if (!document.hidden) {
        let ok = false;
        try {
          ok = await read(AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]));
        } catch {
          /* Interrupted reads are counted below. */
        }
        if (controller.signal.aborted) return;
        failures = ok ? 0 : failures + 1;
        if (failures >= 3) {
          pause(new Date());
          return;
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(run, 2500);
    }
    timer = setTimeout(run, attempt ? 0 : 2500);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [enabled, pausedAt, attempt, read]);
  return {
    pausedAt: enabled ? pausedAt : null,
    resume: () => {
      pause(null);
      restart((x) => x + 1);
    },
  };
}
export function PaymentInterrupted({ id, at, resume }: { id: string; at: Date; resume: () => void }) {
  return (
    <div role="alert" className="dashboard-surface dashboard-surface--padded space-y-3">
      <h2>支付结果查询中断</h2>
      <p>
        订单号 {id} · 最近查询 {at.toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间）
      </p>
      <p>连续 3 次查询未成功。请检查网络后重新查询，避免重复支付。</p>
      <button type="button" className="dashboard-button dashboard-button--primary" onClick={resume}>
        重新查询
      </button>
    </div>
  );
}
