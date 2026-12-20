import React from 'react';
import {
  Users,
  Layers,
  Trash2,
  Copy,
  Link2,
  Building2,
  Globe,
  Clock,
  Eye,
  Lock,
  Unlock,
} from 'lucide-react';
import { ExamSitting } from '../../types';
import { sittingsApi } from '../../services/api';
import { toast } from 'sonner';

interface SittingsTabProps {
  sittings: ExamSitting[];
  setIsCreateSittingModalOpen: (isOpen: boolean) => void;
  setSittingToEdit: (sitting: ExamSitting | null) => void;
  setSelectedSittingForResults: (sitting: ExamSitting | null) => void;
  fetchData: () => void;
  setConfirmConfig: (config: any) => void;
  handleDeleteSitting: (sittingId: number, sittingName: string) => void;
}

const formatShortDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

export const SittingsTab: React.FC<SittingsTabProps> = ({
  sittings,
  setIsCreateSittingModalOpen,
  setSittingToEdit,
  setSelectedSittingForResults,
  fetchData,
  setConfirmConfig,
  handleDeleteSitting,
}) => {
  const handleCopyCode = async (roomCode: string) => {
    try {
      await navigator.clipboard.writeText(roomCode);
      toast.success(`Đã sao chép mã phòng thi: ${roomCode}`);
    } catch {
      toast.info(`Mã phòng thi: ${roomCode}`);
    }
  };

  const handleCopyInviteLink = async (roomCode: string) => {
    const link = `${window.location.origin}/register?room_code=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Đã sao chép link mời đăng ký & vào ca thi!');
    } catch {
      toast.info(link);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Users className="h-6 w-6 text-purple-400" />
          <div>
            <h3 className="text-xl font-bold text-white uppercase">Quản lý Ca Thi (Tổ chức thi tập trung)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Gom nhiều mã đề thi thành một phòng thi, phát đề xoay vòng/ngẫu nhiên, giám sát & xét giải liên trường.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setSittingToEdit(null);
            setIsCreateSittingModalOpen(true);
          }}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:from-purple-500 hover:to-indigo-500 transition-all cursor-pointer shrink-0"
        >
          <span className="font-bold text-lg leading-none mb-0.5">+</span> Tạo Ca Thi Mới
        </button>
      </div>

      {sittings.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-12 text-center text-sm text-slate-500">
          <Users className="h-12 w-12 text-slate-700 mx-auto mb-4" />
          Chưa có Ca thi nào. Hãy tạo Ca thi để tổ chức thi tập trung tự động phát nhiều mã đề!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {sittings.map((sitting) => {
            const canControl = sitting.can_control !== false;
            const scopeBadge =
              sitting.sitting_scope === 'INTER_SCHOOL'
                ? { label: 'Liên trường', icon: <Globe className="h-3 w-3" />, cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' }
                : sitting.sitting_scope === 'CLASS'
                ? { label: 'Theo lớp', icon: <Users className="h-3 w-3" />, cls: 'bg-blue-500/15 text-blue-300 border-blue-500/30' }
                : { label: 'Toàn trường', icon: <Building2 className="h-3 w-3" />, cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };

            return (
              <div
                key={sitting.id}
                className="rounded-2xl border border-slate-800 bg-slate-950 flex flex-col hover:border-slate-700 transition-all"
              >
                <div className="p-5 border-b border-slate-800 space-y-3 flex-1">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          sitting.is_active
                            ? 'bg-emerald-950/50 text-emerald-400 border-emerald-800/50'
                            : 'bg-amber-950/50 text-amber-400 border-amber-800/50'
                        }`}
                      >
                        {sitting.is_active ? 'ĐANG MỞ' : 'BẢN NHÁP'}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${scopeBadge.cls}`}>
                        {scopeBadge.icon}
                        {scopeBadge.label}
                      </span>
                      {!canControl && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-amber-500/30 bg-amber-500/10 text-amber-300">
                          <Eye className="h-2.5 w-2.5" /> Chỉ xem
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(sitting.room_code)}
                      title="Bấm để sao chép mã phòng thi"
                      className="inline-flex items-center gap-1 font-mono bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 px-2 py-1 rounded font-bold text-[11px] border border-purple-500/30 cursor-pointer"
                    >
                      MÃ: {sitting.room_code}
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>

                  <div>
                    <h4 className="font-bold text-white text-base mb-1">{sitting.name}</h4>
                    <p className="text-xs text-slate-400 line-clamp-2">{sitting.description || 'Không có mô tả'}</p>
                  </div>

                  {(sitting.start_time || sitting.end_time) && (
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-mono">
                      <Clock className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                      <span>
                        {sitting.start_time ? formatShortDate(sitting.start_time) : 'Mở ngay'} →{' '}
                        {sitting.end_time ? formatShortDate(sitting.end_time) : 'Không hạn'}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-slate-300">
                      {sitting.are_results_released ? (
                        <><Unlock className="h-3 w-3 text-emerald-400" /> Đang mở điểm</>
                      ) : (
                        <><Lock className="h-3 w-3 text-amber-400" /> Đang khóa điểm</>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(sitting.room_code)}
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-0.5 text-indigo-300 font-semibold cursor-pointer"
                    >
                      <Link2 className="h-3 w-3" />
                      Sao chép link mời thi
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800 flex items-center gap-2">
                      <Layers className="h-4 w-4 text-indigo-400" />
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Số đề thi</div>
                        <div className="text-xs font-bold text-slate-300">{sitting.exams_count} đề</div>
                      </div>
                    </div>
                    <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800 flex items-center gap-2">
                      <Users className="h-4 w-4 text-blue-400" />
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">HS đã phân</div>
                        <div className="text-xs font-bold text-slate-300">{sitting.total_students} HS</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-900/30 flex flex-wrap items-center gap-2 justify-end rounded-b-2xl">
                  {canControl && (
                    <button
                      onClick={async () => {
                        if (sitting.is_active) {
                          setConfirmConfig({
                            isOpen: true,
                            title: 'Xác nhận thu hồi',
                            message: 'Thu hồi ca thi này? Học sinh sẽ không thể vào thi mới nữa.',
                            onConfirm: async () => {
                              try {
                                await sittingsApi.deactivate(sitting.id);
                                toast.success('Đã thu hồi ca thi.');
                                fetchData();
                              } catch {
                                toast.error('Thu hồi ca thi thất bại.');
                              }
                            },
                          });
                        } else {
                          try {
                            await sittingsApi.activate(sitting.id);
                            toast.success(`Đã kích hoạt ca thi [${sitting.room_code}]!`);
                            fetchData();
                          } catch (err: any) {
                            toast.error(err.response?.data?.detail || 'Kích hoạt ca thi thất bại.');
                          }
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                        sitting.is_active
                          ? 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                          : 'bg-emerald-600/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-600/30'
                      }`}
                    >
                      {sitting.is_active ? 'Thu hồi' : 'Kích hoạt'}
                    </button>
                  )}
                  {canControl && (
                    <button
                      onClick={() => {
                        setSittingToEdit(sitting);
                        setIsCreateSittingModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600/20 text-amber-400 border border-amber-500/30 hover:bg-amber-600/30 text-xs font-bold transition-all cursor-pointer"
                    >
                      Sửa
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedSittingForResults(sitting)}
                    className="px-3 py-1.5 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30 hover:bg-blue-600/30 text-xs font-bold transition-all cursor-pointer"
                  >
                    Giám sát & Bảng điểm
                  </button>
                  {canControl && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSitting(sitting.id, sitting.name)}
                      className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-500 hover:text-red-400 hover:border-red-800 transition-all cursor-pointer"
                      title="Xóa ca thi này"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
