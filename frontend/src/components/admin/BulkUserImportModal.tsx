import React, { useState } from 'react';
import { authApi } from '../../services/api';
import { ClassRoom } from '../../types';
import {
  Users,
  Upload,
  X,
  AlertCircle,
  CheckCircle2,
  Download,
  Wand2,
  Building2,
  FileSpreadsheet,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';

interface ImportedAccount {
  username: string;
  full_name: string;
  school: string;
  province?: string;
  class_name: string;
  student_id: string;
  password_display: string;
}

interface Props {
  onClose: () => void;
  onSuccess: () => void;
  classRooms?: ClassRoom[];
  isAdmin?: boolean;
  defaultSchool?: string;
  defaultProvince?: string;
}

const stripVietnamese = (str: string): string =>
  (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const makeSlugFromName = (fullName: string, idx: number, prefix: string): string => {
  const clean = stripVietnamese(fullName).replace(/[^a-z0-9\s]/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const pfx = stripVietnamese(prefix).replace(/[^a-z0-9]/g, '');
  if (parts.length === 0) return `${pfx || 'hs'}_${String(idx + 1).padStart(3, '0')}`;
  const lastName = parts[parts.length - 1];
  const initials = parts.slice(0, -1).map((p) => p[0]).join('');
  return `${pfx ? pfx + '_' : ''}${lastName}${initials}${String(idx + 1).padStart(2, '0')}`;
};

export const BulkUserImportModal: React.FC<Props> = ({
  onClose,
  onSuccess,
  classRooms = [],
  isAdmin = false,
  defaultSchool = 'THPT Quất Lâm',
  defaultProvince = 'Tỉnh Ninh Bình',
}) => {
  const [schoolInput, setSchoolInput] = useState<string>(defaultSchool);
  const [provinceInput, setProvinceInput] = useState<string>(defaultProvince);
  const [classroomId, setClassroomId] = useState<string>('');
  const [sbdPrefix, setSbdPrefix] = useState<string>('QL');
  const [jsonInput, setJsonInput] = useState<string>(`[
  {
    "full_name": "Nguyễn Thanh Tùng",
    "class_name": "12A1",
    "role": "STUDENT",
    "password": ""
  },
  {
    "full_name": "Phạm Tuyết Mai",
    "class_name": "12A1",
    "role": "STUDENT",
    "password": ""
  }
]`);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [resultMsg, setResultMsg] = useState<string>('');
  const [importedAccounts, setImportedAccounts] = useState<ImportedAccount[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const handleDownloadTemplate = async () => {
    try {
      const XLSX = await import('xlsx');
      const rows = [
        {
          'Họ và tên': 'Nguyễn Văn An',
          'Lớp': '12A1',
          'SBD': `${sbdPrefix || 'QL'}-001`,
          'Tài khoản': 'hs_an01',
          'Mật khẩu': '',
          'Vai trò': 'STUDENT',
        },
        {
          'Họ và tên': 'Trần Thị Bình',
          'Lớp': '12A1',
          'SBD': `${sbdPrefix || 'QL'}-002`,
          'Tài khoản': '',
          'Mật khẩu': '',
          'Vai trò': 'STUDENT',
        },
      ];
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 12 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh_sach_HS');
      XLSX.writeFile(wb, 'Mau_Nhap_Danh_Sach_Thi_Sinh.xlsx');
      toast.success('Đã tải file Excel mẫu!');
    } catch {
      toast.error('Không thể xuất file Excel mẫu.');
    }
  };

  const handleAutoGenerateSbdAndUsernames = () => {
    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed)) {
        throw new Error('Dữ liệu phải là mảng JSON [].');
      }
      const pfx = (sbdPrefix || 'TS').trim().toUpperCase();
      const updated = parsed.map((row: any, idx: number) => {
        const sbd = row.student_id?.trim() ? row.student_id.trim() : `${pfx}-${String(idx + 1).padStart(3, '0')}`;
        const username = row.username?.trim()
          ? row.username.trim()
          : makeSlugFromName(row.full_name || '', idx, pfx);
        const pwd = row.password ? String(row.password) : `${pfx}@${String(idx + 1).padStart(3, '0')}`;
        return {
          ...row,
          role: isAdmin ? (row.role || 'STUDENT') : 'STUDENT',
          student_id: sbd,
          username,
          password: pwd,
        };
      });
      setJsonInput(JSON.stringify(updated, null, 2));
      setError('');
      toast.success(`Đã sinh tự động SBD & tài khoản cho ${updated.length} thí sinh.`);
    } catch (err: any) {
      setError(err.message || 'JSON không hợp lệ để sinh tự động.');
    }
  };

  const handleExportAccountCards = async () => {
    if (!importedAccounts.length) return;
    try {
      const XLSX = await import('xlsx');
      const rows = importedAccounts.map((acc, idx) => ({
        'STT': idx + 1,
        'Trường': acc.school || schoolInput,
        'Lớp': acc.class_name || '',
        'Họ và tên': acc.full_name,
        'SBD': acc.student_id || '',
        'Tài khoản': acc.username,
        'Mật khẩu': acc.password_display || '(giữ nguyên)',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 24 },
        { wch: 14 },
        { wch: 26 },
        { wch: 14 },
        { wch: 20 },
        { wch: 18 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'The_Tai_Khoan_Du_Thi');
      const safePfx = (sbdPrefix || 'DS').replace(/[^a-zA-Z0-9_-]/g, '');
      XLSX.writeFile(wb, `The_Tai_Khoan_Du_Thi_${safePfx}.xlsx`);
      toast.success(`Đã xuất thẻ dự thi cho ${rows.length} thí sinh!`);
    } catch {
      toast.error('Không thể xuất file thẻ tài khoản dự thi.');
    }
  };

  const handleImport = async () => {
    setError('');
    setResultMsg('');
    setImportErrors([]);
    setIsLoading(true);

    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed)) {
        throw new Error('Dữ liệu nhập vào phải là một mảng danh sách người dùng (Array []).');
      }
      const res = await authApi.bulkImportUsers({
        users: parsed,
        classroom_id: classroomId ? Number(classroomId) : null,
        sbd_prefix: sbdPrefix.trim() || undefined,
        default_school: schoolInput.trim() || undefined,
        default_province: provinceInput.trim() || undefined,
      });
      setResultMsg(res.message || 'Nhập danh sách người dùng thành công!');
      setImportedAccounts(Array.isArray(res.imported_accounts) ? res.imported_accounts : []);
      setImportErrors(Array.isArray(res.errors) ? res.errors : []);
      onSuccess();
      toast.success(res.message || 'Đã nhập danh sách thí sinh thành công!');
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.detail || err.message || 'Dữ liệu không đúng cú pháp JSON.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-3xl rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-6 pb-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Nhập Danh Sách Thí Sinh & Xuất Thẻ Dự Thi</h3>
              <p className="text-xs text-slate-400">
                {isAdmin
                  ? 'Admin có thể nhập tài khoản cho mọi trường và mọi vai trò'
                  : `Giáo viên nhập nhanh học sinh thuộc trường ${defaultSchool} & tự động gán lớp`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng hộp thoại nhập danh sách"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex flex-col gap-4 min-h-0">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {resultMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{resultMsg}</span>
                </div>
                {importedAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportAccountCards}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Xuất Thẻ Tài Khoản Dự Thi (.xlsx) ({importedAccounts.length})
                  </button>
                )}
              </div>
              {importErrors.length > 0 && (
                <ul className="list-disc list-inside text-[11px] text-amber-300 space-y-0.5 pt-1 border-t border-emerald-500/20">
                  {importErrors.slice(0, 6).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                  {importErrors.length > 6 && <li>... và {importErrors.length - 6} dòng lỗi khác.</li>}
                </ul>
              )}
            </div>
          )}

          {/* School, Classroom, SBD Prefix Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl border border-slate-800 bg-slate-950/60">
            <div>
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300 mb-1">
                <Building2 className="h-3.5 w-3.5 text-blue-400" />
                Trường áp dụng
                {!isAdmin && <Lock className="h-3 w-3 text-amber-400 ml-1" />}
              </label>
              {isAdmin ? (
                <input
                  type="text"
                  value={schoolInput}
                  onChange={(e) => setSchoolInput(e.target.value)}
                  placeholder="vd: THPT Quất Lâm"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 truncate">
                  {defaultSchool}
                </div>
              )}
              {isAdmin && (
                <input
                  type="text"
                  value={provinceInput}
                  onChange={(e) => setProvinceInput(e.target.value)}
                  placeholder="Tỉnh/TP"
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 focus:border-blue-500 focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Gán trực tiếp vào Lớp học
              </label>
              <select
                value={classroomId}
                onChange={(e) => setClassroomId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="">-- Không gán tự động --</option>
                {classRooms.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.name} ({cr.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Tiền tố SBD (Auto-SBD)
              </label>
              <input
                type="text"
                value={sbdPrefix}
                onChange={(e) => setSbdPrefix(e.target.value.toUpperCase())}
                placeholder="vd: QL, LQD"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300">
              Tải file Excel (.xlsx / .csv) hoặc chỉnh sửa JSON:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-blue-400" />
                Tải file Excel mẫu (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleAutoGenerateSbdAndUsernames}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition-colors cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Sinh SBD & Tài khoản tự động
              </button>
            </div>
          </div>

          {/* File Dropzone */}
          <div className="border-2 border-dashed border-slate-700 bg-slate-900/50 rounded-xl p-4 text-center cursor-pointer hover:border-blue-500 transition-colors flex flex-col items-center justify-center relative overflow-hidden">
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const XLSX = await import('xlsx');
                  const reader = new FileReader();
                  reader.onload = (evt) => {
                    try {
                      const bstr = evt.target?.result;
                      const wb = XLSX.read(bstr, { type: 'binary' });
                      const ws = wb.Sheets[wb.SheetNames[0]];
                      const data = XLSX.utils.sheet_to_json(ws);
                      const mappedData = data
                        .map((row: any) => {
                          const getVal = (keys: string[]) => {
                            for (const k of keys) {
                              if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') return row[k];
                              if (row[k.toLowerCase()] !== undefined && row[k.toLowerCase()] !== null && String(row[k.toLowerCase()]).trim() !== '') return row[k.toLowerCase()];
                              if (row[k.toUpperCase()] !== undefined && row[k.toUpperCase()] !== null && String(row[k.toUpperCase()]).trim() !== '') return row[k.toUpperCase()];
                            }
                            return undefined;
                          };
                          return {
                            username: String(getVal(['username', 'Tên đăng nhập', 'Tài khoản']) || '').trim(),
                            password: String(getVal(['password', 'Mật khẩu']) || '').trim(),
                            full_name: String(getVal(['full_name', 'Họ và tên', 'Họ tên', 'Tên']) || '').trim(),
                            role: isAdmin ? String(getVal(['role', 'Vai trò']) || 'STUDENT').trim() : 'STUDENT',
                            class_name: String(getVal(['class_name', 'Lớp']) || '').trim(),
                            student_id: String(getVal(['student_id', 'SBD', 'Mã HS', 'Mã số']) || '').trim(),
                          };
                        })
                        .filter((item) => item.username || item.full_name);

                      setJsonInput(JSON.stringify(mappedData, null, 2));
                      setResultMsg(`Đã trích xuất ${mappedData.length} dòng từ file Excel. Bạn có thể bấm "Sinh SBD & Tài khoản tự động" nếu cột tài khoản còn trống.`);
                      setError('');
                    } catch {
                      setError('Lỗi xử lý file Excel. Đảm bảo file không bị hỏng.');
                    }
                  };
                  reader.readAsBinaryString(file);
                } catch {
                  setError('Không thể nạp thư viện XLSX.');
                }
                e.target.value = '';
              }}
            />
            <Upload className="w-7 h-7 text-slate-500 mb-1.5" />
            <p className="text-xs font-semibold text-slate-300">Kéo thả file Excel (.xlsx, .csv) hoặc bấm để chọn file</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Hỗ trợ cột tiếng Việt: Họ và tên, Lớp, SBD, Tài khoản, Mật khẩu</p>
          </div>

          <textarea
            rows={8}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            className="w-full font-mono text-xs rounded-xl border border-slate-700 bg-slate-950 p-4 text-emerald-400 placeholder-slate-600 focus:border-blue-500 focus:outline-none custom-scrollbar"
          />

          {/* Preview Imported Account Cards */}
          {importedAccounts.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">
                  Danh sách tài khoản vừa nhập ({importedAccounts.length})
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-900 text-slate-400 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">STT</th>
                      <th className="py-2 px-3">Họ và tên</th>
                      <th className="py-2 px-3">Lớp</th>
                      <th className="py-2 px-3">SBD</th>
                      <th className="py-2 px-3">Tài khoản</th>
                      <th className="py-2 px-3">Mật khẩu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-200">
                    {importedAccounts.map((acc, idx) => (
                      <tr key={`${acc.username}-${idx}`}>
                        <td className="py-1.5 px-3 text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-3 font-medium">{acc.full_name}</td>
                        <td className="py-1.5 px-3">{acc.class_name || '—'}</td>
                        <td className="py-1.5 px-3 font-mono text-indigo-300">{acc.student_id || '—'}</td>
                        <td className="py-1.5 px-3 font-mono text-blue-300">{acc.username}</td>
                        <td className="py-1.5 px-3 font-mono text-emerald-300">{acc.password_display}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 pt-4 flex items-center justify-end gap-3 border-t border-slate-800 shrink-0">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-400 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {importedAccounts.length > 0 ? 'Đóng' : 'Hủy'}
          </button>
          <button
            onClick={handleImport}
            disabled={isLoading}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/30 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {isLoading ? 'Đang nhập...' : 'Xác nhận Nhập Danh Sách'}
          </button>
        </div>
      </div>
    </div>
  );
};
