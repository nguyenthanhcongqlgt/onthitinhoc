import React from 'react';
import { Database, AlertCircle, Info, Table2 } from 'lucide-react';
import { ExecutionResult, SqlResultTable } from '../../services/codeRunner';

interface SqlQueryResultsViewProps {
  result: ExecutionResult | null;
  runButtonLabel?: string;
}

export const SqlQueryResultsView: React.FC<SqlQueryResultsViewProps> = ({
  result,
  runButtonLabel = 'Chạy Code',
}) => {
  const tables: SqlResultTable[] =
    result?.tableResults && result.tableResults.length > 0
      ? result.tableResults
      : result?.tableData && result.tableData.columns.length > 0
      ? [{ index: 1, ...result.tableData }]
      : [];

  const totalRows = tables.reduce((acc, t) => acc + t.rowCount, 0);

  return (
    <div className="space-y-3">
      {result?.notice && (
        <div className="p-3.5 rounded-2xl bg-blue-950/50 border border-blue-800/80 text-blue-200 text-xs flex items-start gap-2.5 shadow-sm">
          <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
          <div className="font-sans leading-relaxed whitespace-pre-line">{result.notice}</div>
        </div>
      )}

      {result?.error && (
        <div className="p-3.5 rounded-2xl bg-red-950/50 border border-red-800/80 text-red-300 text-xs flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          <div className="font-mono whitespace-pre-wrap">{result.error}</div>
        </div>
      )}

      {tables.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span className="font-semibold text-emerald-400">
              {tables.length > 1
                ? `✓ Trả về ${tables.length} bảng kết quả (Tổng ${totalRows} hàng)`
                : `✓ Trả về ${tables[0].rowCount} hàng kết quả`}
            </span>
          </div>

          {tables.map((tbl, tIdx) => (
            <div
              key={`${tbl.index}-${tIdx}`}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 shadow-md overflow-hidden"
            >
              {(tables.length > 1 || tbl.title) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-800 bg-slate-900/95 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 shrink-0">
                      <Table2 className="h-3 w-3" />
                      Bảng #{tbl.index}
                    </span>
                    {tbl.title && (
                      <span
                        className="font-mono text-[11px] text-slate-300 truncate max-w-[360px]"
                        title={tbl.title}
                      >
                        {tbl.title}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {tbl.rowCount} hàng
                  </span>
                </div>
              )}

              <div className="overflow-auto max-h-72">
                <table className="w-full text-left text-xs font-mono border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-slate-300 font-bold">
                    <tr>
                      <th className="px-3 py-2 text-slate-400 text-center w-10 border-r border-slate-800/60">#</th>
                      {tbl.columns.map((col, idx) => (
                        <th key={idx} className="px-3.5 py-2.5 border-r border-slate-800/60 last:border-r-0 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {tbl.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={tbl.columns.length + 1}
                          className="px-4 py-4 text-center text-xs font-sans text-slate-400 italic"
                        >
                          Truy vấn hợp lệ nhưng không có hàng nào thỏa điều kiện (0 hàng).
                        </td>
                      </tr>
                    ) : (
                      tbl.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-800/40 transition-colors">
                          <td className="px-3 py-2 text-slate-400 text-center text-[11px] border-r border-slate-800/40">
                            {rIdx + 1}
                          </td>
                          {row.map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-3.5 py-2 border-r border-slate-800/40 last:border-r-0 text-slate-200 whitespace-nowrap"
                            >
                              {val !== null && val !== undefined ? (
                                String(val)
                              ) : (
                                <span className="text-slate-400 italic">NULL</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : result?.stdout ? (
        <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-800/60 text-emerald-300 text-xs font-mono whitespace-pre-wrap">
          {result.stdout}
        </div>
      ) : !result ? (
        <div className="text-center py-12 text-slate-400 space-y-2">
          <Database className="h-10 w-10 mx-auto text-slate-500" />
          <p className="text-xs">
            Bấm <strong>{runButtonLabel}</strong> để thực thi câu lệnh SQL trên CSDL mẫu
          </p>
        </div>
      ) : null}
    </div>
  );
};

