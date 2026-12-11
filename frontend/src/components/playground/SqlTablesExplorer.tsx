import React, { useState, useEffect } from 'react';
import { Database, Table2, Key, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { SqlDatabaseSnapshot } from '../../services/codeRunner';

interface SqlTablesExplorerProps {
  snapshot: SqlDatabaseSnapshot | null;
  isLoading?: boolean;
  onRefresh: () => void;
  maxBodyHeightClass?: string;
}

export const SqlTablesExplorer: React.FC<SqlTablesExplorerProps> = ({
  snapshot,
  isLoading = false,
  onRefresh,
  maxBodyHeightClass = 'max-h-56',
}) => {
  const [selectedTableName, setSelectedTableName] = useState<string>('');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const tables = snapshot?.tables || [];

  useEffect(() => {
    if (tables.length === 0) {
      setSelectedTableName('');
      return;
    }
    const stillExists = tables.some((t) => t.name === selectedTableName);
    if (!stillExists) {
      setSelectedTableName(tables[0].name);
    }
  }, [tables, selectedTableName]);

  const activeTable = tables.find((t) => t.name === selectedTableName) || tables[0] || null;

  return (
    <div className="border-t border-slate-800 bg-slate-900/75 flex flex-col shrink-0">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800/80 bg-slate-900/95">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-slate-200 truncate">
            Các bảng hiện có trong CSDL:
          </span>
          <span className="inline-flex items-center rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
            {snapshot?.dbName || 'QuanLyHocSinh'}
          </span>
          <span className="text-[11px] text-slate-400 font-medium">
            ({tables.length} bảng)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/90 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
            title="Cập nhật lại dữ liệu các bảng"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-700 bg-slate-800/90 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title={isCollapsed ? 'Mở rộng danh sách bảng' : 'Thu gọn'}
          >
            {isCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isCollapsed ? 'Mở bảng' : 'Thu gọn'}</span>
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3 space-y-2.5">
          {tables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700/90 bg-slate-950/60 px-4 py-4 text-center text-xs text-slate-400">
              CSDL <span className="font-mono text-emerald-300">{snapshot?.dbName || 'hiện tại'}</span> chưa có bảng nào. Hãy chạy lệnh{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono">CREATE TABLE ...</code> để tạo bảng, bảng sẽ tự động hiển thị tại đây.
            </div>
          ) : (
            <>
              {/* Table selector tabs + Schema badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {tables.map((t) => {
                    const isSelected = activeTable?.name === t.name;
                    return (
                      <button
                        key={t.name}
                        type="button"
                        onClick={() => setSelectedTableName(t.name)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-bold border transition-all shrink-0 ${
                          isSelected
                            ? 'bg-emerald-500/20 border-emerald-500/70 text-emerald-300 shadow-sm'
                            : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <Table2 className="h-3.5 w-3.5" />
                        <span>{t.name}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                            isSelected ? 'bg-emerald-500/30 text-emerald-200' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {t.totalRows}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeTable && (
                  <div className="text-[11px] text-slate-400 font-mono">
                    {activeTable.columns.length} cột • {activeTable.totalRows} bản ghi
                    {activeTable.truncated ? ` (hiển thị ${activeTable.rows.length} dòng đầu)` : ''}
                  </div>
                )}
              </div>

              {/* Selected table data & column metadata */}
              {activeTable && (
                <div className={`overflow-auto rounded-xl border border-slate-800 bg-slate-950/90 ${maxBodyHeightClass}`}>
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-slate-200">
                      <tr>
                        <th className="px-2.5 py-2 text-slate-500 text-center w-9 border-r border-slate-800/70">#</th>
                        {activeTable.columns.map((col) => (
                          <th
                            key={col.name}
                            className="px-3 py-1.5 border-r border-slate-800/70 last:border-r-0 align-top whitespace-nowrap"
                          >
                            <div className="flex items-center gap-1 font-bold text-slate-200">
                              {col.pk && (
                                <span title="Khóa chính (Primary Key)" className="inline-flex items-center text-amber-400">
                                  <Key className="h-3 w-3" />
                                </span>
                              )}
                              <span>{col.name}</span>
                            </div>
                            <div className="text-[10px] font-normal text-slate-400">
                              {col.type}
                              {col.notnull && !col.pk ? ' • NOT NULL' : ''}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {activeTable.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={activeTable.columns.length + 1}
                            className="px-4 py-4 text-center text-xs font-sans text-slate-400 italic"
                          >
                            Bảng <span className="font-mono text-slate-300">{activeTable.name}</span> hiện chưa có bản ghi nào (0 dòng).
                          </td>
                        </tr>
                      ) : (
                        activeTable.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-slate-800/35 transition-colors">
                            <td className="px-2.5 py-1.5 text-slate-500 text-center text-[11px] border-r border-slate-800/40">
                              {rIdx + 1}
                            </td>
                            {row.map((val, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-1.5 border-r border-slate-800/40 last:border-r-0 text-slate-200 whitespace-nowrap max-w-[260px] truncate"
                                title={val !== null && val !== undefined ? String(val) : 'NULL'}
                              >
                                {val !== null && val !== undefined ? (
                                  String(val)
                                ) : (
                                  <span className="text-slate-500 italic">NULL</span>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
