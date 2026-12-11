import React, { useState } from 'react';
import { History, Lock, Copy, Check, ClipboardList } from 'lucide-react';

export interface SqlExecutedEntry {
  id: string;
  stepNumber: number;
  sql: string;
  commandLabel: string;
  executedAt: string;
  dbName: string;
  summary: string;
  autoMoved: boolean;
}

interface SqlExecutedHistoryProps {
  entries: SqlExecutedEntry[];
}

export const SqlExecutedHistory: React.FC<SqlExecutedHistoryProps> = ({ entries }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState<boolean>(false);

  const handleCopyOne = (entry: SqlExecutedEntry) => {
    navigator.clipboard.writeText(entry.sql);
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1800);
  };

  const handleCopyAll = () => {
    const combined = entries
      .map((e) => `-- [Bước ${e.stepNumber} | ${e.executedAt} | ${e.dbName}]\n${e.sql.trim()}`)
      .join('\n\n');
    navigator.clipboard.writeText(combined);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1800);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-950 overflow-hidden">
      {/* Top read-only banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800/80 bg-slate-900/70 shrink-0">
        <div className="flex items-center gap-2 text-[11px] text-amber-300/95">
          <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>
            Chỉ xem lại các lệnh đã thực thi thành công — <strong>không chạy lại</strong> để tránh lỗi trùng bảng / trùng dữ liệu.
          </span>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={handleCopyAll}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Sao chép toàn bộ các lệnh đã chạy để lưu bài làm"
          >
            {copiedAll ? <Check className="h-3 w-3 text-emerald-400" /> : <ClipboardList className="h-3 w-3" />}
            <span>{copiedAll ? 'Đã chép tất cả' : 'Chép toàn bộ'}</span>
          </button>
        )}
      </div>

      {/* History list */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {entries.length === 0 ? (
          <div className="text-center py-12 px-4 space-y-2 text-slate-400">
            <History className="h-9 w-9 mx-auto text-slate-600" />
            <p className="text-xs font-medium text-slate-300">Chưa có lệnh SQL nào được chuyển vào mục này</p>
            <p className="text-[11px] text-slate-500 leading-relaxed max-w-md mx-auto">
              Các lệnh thay đổi CSDL (<code>CREATE</code>, <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>,{' '}
              <code>ALTER</code>, <code>DROP</code>) sau khi chạy thành công sẽ tự động chuyển sang đây. Lệnh{' '}
              <code>SELECT</code> có thể bấm nút <strong>Chuyển sang Đã chạy</strong> để lưu lại.
            </p>
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/80 bg-slate-900 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-slate-200">Bước #{entry.stepNumber}</span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-300">
                    {entry.commandLabel}
                  </span>
                  <span className="text-slate-400 font-mono">{entry.executedAt}</span>
                  <span className="text-slate-500 hidden sm:inline">• DB: {entry.dbName}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">
                    {entry.autoMoved ? 'Tự chuyển' : 'Chuyển tay'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyOne(entry)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                    title="Sao chép lệnh này (chỉ xem, không chạy lại)"
                  >
                    {copiedId === entry.id ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedId === entry.id ? 'Đã chép' : 'Chép'}</span>
                  </button>
                </div>
              </div>

              <pre className="p-3 text-xs font-mono text-emerald-200/95 bg-slate-950/80 whitespace-pre-wrap overflow-x-auto leading-relaxed select-text">
                {entry.sql}
              </pre>

              {entry.summary && (
                <div className="px-3 py-1 bg-slate-900/50 border-t border-slate-800/60 text-[11px] text-slate-400">
                  ✓ {entry.summary}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
