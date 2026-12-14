import { SubmissionType } from '../types';

export function formatDurationCompact(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || isNaN(seconds)) return '—';
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}g ${String(m).padStart(2, '0')}p ${String(s).padStart(2, '0')}s`;
  }
  if (m > 0) {
    return `${m}p ${String(s).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

export function formatCountdownMMSS(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || isNaN(seconds)) return '--:--';
  const neg = seconds < 0;
  const total = Math.abs(Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const body =
    h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return neg ? `-${body}` : body;
}

export function formatTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function getSubmissionBadgeMeta(
  submissionType?: SubmissionType | string | null,
  fallbackDisplay?: string | null
): { label: string; className: string } | null {
  const code = (submissionType || '').toUpperCase();
  if (code === 'MANUAL') {
    return {
      label: fallbackDisplay || 'Tự bấm nộp',
      className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    };
  }
  if (code === 'AUTO_TIMEOUT') {
    return {
      label: fallbackDisplay || 'Hết giờ tự nộp',
      className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    };
  }
  if (code === 'FORCE_TEACHER') {
    return {
      label: fallbackDisplay || 'GV thu bài',
      className: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    };
  }
  if (code === 'AUTO_VIOLATION') {
    return {
      label: fallbackDisplay || 'Khóa do vi phạm',
      className: 'bg-red-500/15 text-red-300 border-red-500/30',
    };
  }
  if (fallbackDisplay) {
    return {
      label: fallbackDisplay,
      className: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
    };
  }
  return null;
}

