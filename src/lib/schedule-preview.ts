function cronPart(field: string, min: number, max: number) {
  const result = new Set<number>();
  for (const part of field.split(',')) {
    const m = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(part);
    if (!m || (m[1] === '*' && m[2])) throw Error();
    const start = m[1] === '*' ? min : Number(m[1]),
      end = m[2] ? Number(m[2]) : m[1] === '*' || m[3] ? max : start,
      step = Number(m[3] || 1);
    if (start < min || start > end || end > max || step < 1) throw Error();
    for (let i = start; i <= end; i += step) result.add(i);
  }
  return [...result].sort((a, b) => a - b);
}
export function nextRun(cron: string, timestamp = Date.now()) {
  try {
    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return;
    const [mins, hours, days, months, week] = [
      [0, 59],
      [0, 23],
      [1, 31],
      [1, 12],
      [0, 7],
    ].map(([min, max], i) => cronPart(parts[i], min, max));
    const now = timestamp + 28800000,
      day = new Date(now);
    day.setUTCHours(0, 0, 0, 0);
    for (let i = 0; i <= 366 * 8; i++, day.setUTCDate(day.getUTCDate() + 1)) {
      const d = days.includes(day.getUTCDate()),
        w = week.includes(day.getUTCDay()) || (day.getUTCDay() === 0 && week.includes(7));
      if (
        !months.includes(day.getUTCMonth() + 1) ||
        !(parts[2] === '*' || parts[4] === '*' ? d && w : d || w)
      )
        continue;
      for (const h of hours)
        for (const m of mins) {
          const at = day.getTime() + 60000 * (60 * h + m);
          if (at > now) return new Date(at - 28800000);
        }
    }
  } catch {
    return null;
  }
}
export const cycles: Record<string, string> = { '* * *': '每天', '* * 1': '每周一', '1 * *': '每月 1 日' };
export function frequency(cron: string) {
  const [m, h, ...rest] = cron.trim().split(/\s+/),
    label = cycles[rest.join(' ')];
  return label && /^\d+$/.test(m) && /^\d+$/.test(h)
    ? label + ' ' + h.padStart(2, '0') + ':' + m.padStart(2, '0')
    : '自定义周期';
}
