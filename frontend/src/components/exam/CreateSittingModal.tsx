import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Users,
  Shield,
  Trash2,
  Building2,
  Globe,
  CheckCircle2,
  Search,
  Plus,
  AlertTriangle,
  Calendar,
  KeyRound,
  Code2,
  Eye,
  BookOpen,
} from 'lucide-react';
import { ExamInfo, ExamScope, ExamSitting, SchoolItem } from '../../types';
import { sittingsApi, authApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  DateTimePickerField,
  parseLocalDateTimeValue,
  toLocalDateTimeValue,
} from '../common/DateTimePickerField';
import { toast } from 'sonner';

interface CreateSittingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  availableExams: ExamInfo[];
  availableClasses: string[];
  sittingToEdit?: ExamSitting | null;
}

const formatDatetimeLocal = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function CreateSittingModal({
  isOpen,
  onClose,
  onCreated,
  availableExams,
  availableClasses,
  sittingToEdit,
}: CreateSittingModalProps) {
  const { user } = useAuth();
  const creatorSchool = sittingToEdit?.creator_school || user?.school || 'THPT Quất Lâm';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [password, setPassword] = useState('');
  const [sittingScope, setSittingScope] = useState<ExamScope>('INTER_SCHOOL');
  const [participatingSchools, setParticipatingSchools] = useState<string[]>([creatorSchool]);
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolResults, setSchoolResults] = useState<SchoolItem[]>([]);
  const [customSchoolInput, setCustomSchoolInput] = useState('');
  const [assignedClasses, setAssignedClasses] = useState('Toàn trường');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [resultReleaseAt, setResultReleaseAt] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [distributionMode, setDistributionMode] = useState<'RANDOM' | 'ROUND_ROBIN' | 'MANUAL'>('RANDOM');
  const [showScore, setShowScore] = useState(true);
  const [showExplanation, setShowExplanation] = useState(true);
  const [allowRunCode, setAllowRunCode] = useState(true);

  const [selectedExams, setSelectedExams] = useState<number[]>([]);
  const [searchExamQuery, setSearchExamQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (sittingToEdit) {
      setName(sittingToEdit.name);
      setDescription(sittingToEdit.description || '');
      setPassword(sittingToEdit.password || '');
      setSittingScope(sittingToEdit.sitting_scope || 'INTER_SCHOOL');
      const ps = Array.isArray(sittingToEdit.participating_schools) ? sittingToEdit.participating_schools : [];
      setParticipatingSchools(ps.length > 0 ? ps : [creatorSchool]);
      setAssignedClasses(sittingToEdit.assigned_classes || 'Toàn trường');
      setStartTime(formatDatetimeLocal(sittingToEdit.start_time));
      setEndTime(formatDatetimeLocal(sittingToEdit.end_time));
      setResultReleaseAt(formatDatetimeLocal(sittingToEdit.result_release_at));
      setMaxAttempts(sittingToEdit.max_attempts || 1);
      setDistributionMode(sittingToEdit.distribution_mode || 'RANDOM');
      setShowScore(sittingToEdit.show_score_after_test);
      setShowExplanation(sittingToEdit.show_explanation_after_test);
      setAllowRunCode(sittingToEdit.allow_run_code);
      setSelectedExams((sittingToEdit.exams_detail || []).map((e) => e.id));
    } else {
      setName('');
      setDescription('');
      setPassword('');
      setSittingScope('SCHOOL');
      setParticipatingSchools([creatorSchool]);
      setAssignedClasses('Toàn trường');
      setStartTime('');
      setEndTime('');
      setResultReleaseAt('');
      setMaxAttempts(1);
      setDistributionMode('ROUND_ROBIN');
      setShowScore(false);
      setShowExplanation(false);
      setAllowRunCode(false);
      setSelectedExams([]);
    }
    setSearchExamQuery('');
    setSchoolSearch('');
    setCustomSchoolInput('');
    setError('');
  }, [isOpen, sittingToEdit, creatorSchool]);

  useEffect(() => {
    if (!isOpen || sittingScope !== 'INTER_SCHOOL') return;
    let active = true;
    const timer = setTimeout(() => {
      authApi
        .getSchools({ search: schoolSearch.trim() || undefined, school_type: 'THPT_ONLY', limit: 80 })
        .then((res) => {
          if (active) setSchoolResults(res.results || []);
        })
        .catch(() => {
          if (active) setSchoolResults([]);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, sittingScope, schoolSearch]);

  const mismatchWarning = useMemo(() => {
    if (selectedExams.length < 2) return '';
    const chosen = availableExams.filter((e) => selectedExams.includes(e.id));
    if (chosen.length < 2) return '';
    const types = new Set(chosen.map((e) => e.exam_type || 'HSG'));
    const scales = new Set(chosen.map((e) => Number(e.total_points || 0).toFixed(1)));
    const warnings: string[] = [];
    if (types.size > 1) warnings.push('khác loại đề (HSG / TN THPT)');
    if (scales.size > 1) warnings.push(`khác thang điểm (${Array.from(scales).join('đ / ')}đ)`);
    return warnings.length > 0
      ? `Lưu ý: Các mã đề đang chọn bị ${warnings.join(' và ')}. Nên chọn các mã đề tương đương khi tổ chức thi tập trung!`
      : '';
  }, [selectedExams, availableExams]);

  const maxSelectedDuration = useMemo(() => {
    const chosen = availableExams.filter((e) => selectedExams.includes(e.id));
    if (chosen.length === 0) return 45;
    return Math.max(...chosen.map((e) => Number(e.duration_minutes) || 45));
  }, [selectedExams, availableExams]);

  const timeValidation = useMemo(() => {
    const sDate = parseLocalDateTimeValue(startTime);
    const eDate = parseLocalDateTimeValue(endTime);
    const rDate = parseLocalDateTimeValue(resultReleaseAt);
    const endBeforeStart = Boolean(sDate && eDate && eDate.getTime() <= sDate.getTime());
    const diffMinutes = sDate && eDate ? Math.round((eDate.getTime() - sDate.getTime()) / 60000) : null;
    const windowTooShort = Boolean(
      diffMinutes !== null && diffMinutes > 0 && selectedExams.length > 0 && diffMinutes < maxSelectedDuration
    );
    const releaseBeforeEnd = Boolean(eDate && rDate && rDate.getTime() < eDate.getTime());
    return { endBeforeStart, diffMinutes, windowTooShort, releaseBeforeEnd };
  }, [startTime, endTime, resultReleaseAt, selectedExams.length, maxSelectedDuration]);

  const handleQuickOpenNow = () => {
    const now = new Date();
    now.setSeconds(0, 0);
    setStartTime(toLocalDateTimeValue(now));
  };

  const handleQuickAutoEnd = () => {
    const base = parseLocalDateTimeValue(startTime) || new Date();
    const end = new Date(base.getTime() + (maxSelectedDuration + 10) * 60 * 1000);
    end.setSeconds(0, 0);
    if (!startTime) {
      const startCopy = new Date(base);
      startCopy.setSeconds(0, 0);
      setStartTime(toLocalDateTimeValue(startCopy));
    }
    setEndTime(toLocalDateTimeValue(end));
  };

  const handleQuickReleaseAtEnd = () => {
    if (!endTime) return;
    setResultReleaseAt(endTime);
  };

  if (!isOpen) return null;

  const handleToggleExam = (id: number) => {
    setSelectedExams((prev) => (prev.includes(id) ? prev.filter((eid) => eid !== id) : [...prev, id]));
  };

  const toggleSchool = (schoolName: string) => {
    const clean = schoolName.trim();
    if (!clean) return;
    setParticipatingSchools((prev) => {
      if (prev.includes(clean)) {
        if (clean.toLowerCase() === creatorSchool.toLowerCase()) return prev;
        return prev.filter((s) => s !== clean);
      }
      return [...prev, clean];
    });
  };

  const handleAddCustomSchool = () => {
    const clean = customSchoolInput.trim();
    if (!clean) return;
    if (!participatingSchools.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setParticipatingSchools((prev) => [...prev, clean]);
    }
    setCustomSchoolInput('');
  };

  const handleAddClass = (cls: string) => {
    if (cls === 'Toàn trường') {
      setAssignedClasses('Toàn trường');
      return;
    }
    const current = assignedClasses
      .split(',')
      .map((c) => c.trim())
      .filter((c) => c && c !== 'Toàn trường');
    if (current.includes(cls)) {
      const next = current.filter((c) => c !== cls);
      setAssignedClasses(next.length > 0 ? next.join(', ') : 'Toàn trường');
    } else {
      setAssignedClasses([...current, cls].join(', '));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Vui lòng nhập tên Ca thi.');
    if (selectedExams.length === 0) return setError('Vui lòng chọn ít nhất 1 đề thi.');
    if (timeValidation.endBeforeStart) {
      return setError('Hạn chót nộp bài phải sau giờ mở ca thi.');
    }

    try {
      setIsSubmitting(true);
      setError('');

      const finalSchools =
        sittingScope === 'INTER_SCHOOL'
          ? Array.from(new Set([creatorSchool, ...participatingSchools].filter(Boolean)))
          : [creatorSchool];

      const payload = {
        name: name.trim(),
        description: description.trim(),
        password: password.trim(),
        sitting_scope: sittingScope,
        participating_schools: finalSchools,
        assigned_classes: sittingScope === 'SCHOOL' ? 'Toàn trường' : (assignedClasses.trim() || 'Toàn trường'),
        start_time: startTime ? new Date(startTime).toISOString() : null,
        end_time: endTime ? new Date(endTime).toISOString() : null,
        result_release_at: resultReleaseAt ? new Date(resultReleaseAt).toISOString() : null,
        max_attempts: maxAttempts,
        distribution_mode: distributionMode,
        show_score_after_test: showScore,
        show_explanation_after_test: showExplanation,
        allow_run_code: allowRunCode,
        exam_ids: selectedExams,
      };

      if (sittingToEdit) {
        await sittingsApi.update(sittingToEdit.id, payload);
        toast.success('Đã cập nhật cấu hình Ca thi tập trung!');
      } else {
        await sittingsApi.create(payload);
        toast.success('Đã tạo Ca thi tập trung mới!');
      }

      onCreated();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!sittingToEdit) return;
    try {
      setIsSubmitting(true);
      await sittingsApi.delete(sittingToEdit.id);
      toast.success('Đã xóa ca thi.');
      onCreated();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Xóa ca thi thất bại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredExams = availableExams.filter((e) =>
    e.title.toLowerCase().includes(searchExamQuery.toLowerCase())
  );

  const scopeCards: Array<{ key: ExamScope; title: string; desc: string; icon: React.ReactNode }> = [
    { key: 'SCHOOL', title: 'Toàn trường', desc: `Nội bộ ${creatorSchool}`, icon: <Building2 className="h-4 w-4" /> },
    { key: 'CLASS', title: 'Theo lớp', desc: 'Chỉ lớp/đội tuyển chọn', icon: <Users className="h-4 w-4" /> },
    { key: 'INTER_SCHOOL', title: 'Liên trường', desc: 'Nhiều trường cụm thi', icon: <Globe className="h-4 w-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-950 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 shadow-lg">
              <Users className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {sittingToEdit ? `Chỉnh sửa Ca Thi [${sittingToEdit.room_code}]` : 'Tạo Ca Thi Tập Trung Mới'}
              </h2>
              <p className="text-xs text-slate-400">
                Gom nhiều mã đề thi, chia ngẫu nhiên/xoay vòng, giám sát và xét giải tập trung toàn ca
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:bg-slate-800 hover:text-white rounded-xl transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          <form id="createSittingForm" onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3.5 bg-red-500/10 text-red-300 rounded-xl border border-red-500/30 flex items-center gap-2 text-xs">
                <Shield className="h-4 w-4 shrink-0 text-red-400" />
                <p>{error}</p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column: Meta, Scope, Timing */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Tên Ca Thi Tập Trung *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="vd: Khảo sát HSG Tin học Cụm Quất Lâm - Lần 1"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Mô tả / Ghi chú cho hội đồng thi</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ghi chú nội quy, thời gian làm bài..."
                    className="w-full px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* 3-Card Scope Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">Phạm vi Ca thi</label>
                  <div className="grid grid-cols-3 gap-2">
                    {scopeCards.map((c) => {
                      const active = sittingScope === c.key;
                      return (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => setSittingScope(c.key)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-purple-500 bg-purple-950/40 ring-1 ring-purple-500 text-white'
                              : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-bold mb-0.5">
                            <span className="inline-flex items-center gap-1">
                              {c.icon}
                              {c.title}
                            </span>
                            {active && <CheckCircle2 className="h-3.5 w-3.5 text-purple-400 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{c.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inter-school Picker */}
                {sittingScope === 'INTER_SCHOOL' && (
                  <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-3.5 space-y-2.5 text-xs">
                    <div className="font-bold text-indigo-200 flex items-center justify-between">
                      <span>Trường tham gia ({participatingSchools.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {participatingSchools.map((sc) => {
                        const isHost = sc.toLowerCase() === creatorSchool.toLowerCase();
                        return (
                          <span
                            key={sc}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                              isHost
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                                : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                            }`}
                          >
                            {sc}
                            {!isHost && (
                              <button type="button" onClick={() => toggleSchool(sc)} className="cursor-pointer hover:text-white">
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={schoolSearch}
                        onChange={(e) => setSchoolSearch(e.target.value)}
                        placeholder="Tìm trường THPT..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    {schoolResults.length > 0 && (
                      <div className="max-h-28 overflow-y-auto custom-scrollbar grid grid-cols-2 gap-1 pr-1">
                        {schoolResults.map((sc) => {
                          const selected = participatingSchools.some((p) => p.toLowerCase() === sc.name.toLowerCase());
                          return (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => toggleSchool(sc.name)}
                              className={`text-left rounded-lg border px-2 py-1 text-[11px] truncate cursor-pointer ${
                                selected
                                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200 font-semibold'
                                  : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              {sc.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={customSchoolInput}
                        onChange={(e) => setCustomSchoolInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSchool();
                          }
                        }}
                        placeholder="Thêm tên trường ngoài danh mục..."
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomSchool}
                        className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {sittingScope === 'CLASS' && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2 text-xs">
                    <label className="block font-bold text-slate-300">Lớp / Đội tuyển được tham gia</label>
                    <input
                      type="text"
                      value={assignedClasses}
                      onChange={(e) => setAssignedClasses(e.target.value)}
                      placeholder="vd: 12A1, 12A2"
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-blue-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddClass('Toàn trường')}
                        className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        Toàn trường
                      </button>
                      {availableClasses.map((c) => {
                        const active = assignedClasses.split(',').map((x) => x.trim().toLowerCase()).includes(c.toLowerCase());
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleAddClass(c)}
                            className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                              active
                                ? 'border-blue-500 bg-blue-500/20 text-blue-200 font-bold'
                                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-slate-300 mb-1">
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                      Mật khẩu phòng thi
                    </label>
                    <input
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Để trống nếu mở tự do"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Số lượt thi tối đa</label>
                    <select
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value={1}>1 lần duy nhất</option>
                      <option value={2}>2 lần</option>
                      <option value={3}>3 lần</option>
                      <option value={99}>Không giới hạn</option>
                    </select>
                  </div>
                </div>

                {/* Timings */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-blue-400" />
                      Thời gian mở, hạn chót &amp; công bố điểm
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={handleQuickOpenNow}
                        className="px-2 py-0.5 rounded-lg border border-blue-500/35 bg-blue-500/15 hover:bg-blue-500/25 text-[10px] font-bold text-blue-300 transition-colors cursor-pointer"
                      >
                        Mở ngay
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickAutoEnd}
                        className="px-2 py-0.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-[10px] font-bold text-indigo-300 transition-colors cursor-pointer"
                        title={`Tự tính hạn chót = Giờ mở + ${maxSelectedDuration}p (đề) + 10p dự phòng`}
                      >
                        Hạn chót +{maxSelectedDuration + 10}p
                      </button>
                      {endTime && (
                        <button
                          type="button"
                          onClick={handleQuickReleaseAtEnd}
                          className="px-2 py-0.5 rounded-lg border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 text-[10px] font-bold text-amber-300 transition-colors cursor-pointer"
                        >
                          Công bố khi hết giờ
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <DateTimePickerField
                      label="Giờ mở ca thi"
                      value={startTime}
                      onChange={setStartTime}
                      placeholder="Chọn ngày & giờ mở..."
                      helperText="Để trống = mở ngay khi kích hoạt"
                      presets={[
                        {
                          label: 'Bây giờ',
                          getValue: () => {
                            const d = new Date();
                            d.setSeconds(0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: '+15 phút',
                          getValue: () => {
                            const d = new Date(Date.now() + 15 * 60 * 1000);
                            d.setSeconds(0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: 'Mai 07:30',
                          getValue: () => {
                            const d = new Date();
                            d.setDate(d.getDate() + 1);
                            d.setHours(7, 30, 0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: 'Mai 13:30',
                          getValue: () => {
                            const d = new Date();
                            d.setDate(d.getDate() + 1);
                            d.setHours(13, 30, 0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                      ]}
                    />

                    <DateTimePickerField
                      label="Hạn chót nộp bài"
                      value={endTime}
                      onChange={setEndTime}
                      minValue={startTime || undefined}
                      error={timeValidation.endBeforeStart}
                      placeholder="Chọn ngày & giờ kết thúc..."
                      helperText={
                        timeValidation.diffMinutes !== null && timeValidation.diffMinutes > 0
                          ? `Khoảng mở: ${timeValidation.diffMinutes} phút`
                          : 'Để trống = không giới hạn hạn chót'
                      }
                      presets={[
                        {
                          label: `+${maxSelectedDuration}p (đúng giờ đề)`,
                          getValue: () => {
                            const base = parseLocalDateTimeValue(startTime) || new Date();
                            const d = new Date(base.getTime() + maxSelectedDuration * 60 * 1000);
                            d.setSeconds(0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: `+${maxSelectedDuration + 10}p (+10p dự phòng)`,
                          getValue: () => {
                            const base = parseLocalDateTimeValue(startTime) || new Date();
                            const d = new Date(base.getTime() + (maxSelectedDuration + 10) * 60 * 1000);
                            d.setSeconds(0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: '+90 phút',
                          getValue: () => {
                            const base = parseLocalDateTimeValue(startTime) || new Date();
                            const d = new Date(base.getTime() + 90 * 60 * 1000);
                            d.setSeconds(0, 0);
                            return toLocalDateTimeValue(d);
                          },
                        },
                        {
                          label: 'Cuối ngày 23:55',
                          getValue: () => {
                            const base = parseLocalDateTimeValue(startTime) || new Date();
                            base.setHours(23, 55, 0, 0);
                            return toLocalDateTimeValue(base);
                          },
                        },
                      ]}
                    />
                  </div>

                  <DateTimePickerField
                    label="Hẹn giờ công bố điểm"
                    accent="amber"
                    value={resultReleaseAt}
                    onChange={setResultReleaseAt}
                    minValue={endTime || startTime || undefined}
                    error={timeValidation.releaseBeforeEnd}
                    placeholder="Chọn thời điểm công bố điểm (tùy chọn)..."
                    helperText="Để trống = áp dụng theo cài đặt xem điểm bên phải"
                    presets={[
                      ...(endTime
                        ? [
                            {
                              label: 'Ngay khi hết giờ',
                              getValue: () => endTime,
                            },
                            {
                              label: 'Sau hết giờ 15p',
                              getValue: () => {
                                const base = parseLocalDateTimeValue(endTime) || new Date();
                                return toLocalDateTimeValue(new Date(base.getTime() + 15 * 60 * 1000));
                              },
                            },
                          ]
                        : []),
                      {
                        label: 'Ngày mai 17:00',
                        getValue: () => {
                          const d = new Date();
                          d.setDate(d.getDate() + 1);
                          d.setHours(17, 0, 0, 0);
                          return toLocalDateTimeValue(d);
                        },
                      },
                    ]}
                  />

                  {timeValidation.endBeforeStart && (
                    <div className="p-2 rounded-xl border border-red-500/40 bg-red-500/10 text-[11px] text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                      <span>Hạn chót nộp bài phải sau giờ mở ca thi.</span>
                    </div>
                  )}
                  {!timeValidation.endBeforeStart && timeValidation.windowTooShort && (
                    <div className="p-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>
                        Khoảng thời gian mở ({timeValidation.diffMinutes} phút) ngắn hơn thời lượng đề ({maxSelectedDuration} phút).
                      </span>
                    </div>
                  )}
                  {timeValidation.releaseBeforeEnd && (
                    <div className="p-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>
                        Giờ công bố điểm đang sớm hơn hạn chót nộp bài (có thể lộ điểm trước khi hết giờ).
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Exams Selection, Distribution, Flags */}
              <div className="flex flex-col space-y-4">
                <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 flex-1 flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">
                      Chọn các Mã Đề Thi ({selectedExams.length})
                    </h3>
                  </div>

                  {mismatchWarning && (
                    <div className="mb-2.5 p-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                      <span>{mismatchWarning}</span>
                    </div>
                  )}

                  <div className="relative mb-2.5">
                    <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Tìm đề thi..."
                      value={searchExamQuery}
                      onChange={(e) => setSearchExamQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-56 space-y-1.5 pr-1 custom-scrollbar">
                    {filteredExams.map((exam) => {
                      const isSelected = selectedExams.includes(exam.id);
                      return (
                        <button
                          key={exam.id}
                          type="button"
                          onClick={() => handleToggleExam(exam.id)}
                          className={`w-full text-left p-2.5 rounded-xl border cursor-pointer flex items-center justify-between gap-2 transition-all ${
                            isSelected
                              ? 'border-emerald-500/70 bg-emerald-950/30 text-white'
                              : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{exam.title}</div>
                            <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-bold text-indigo-300">{exam.exam_type === 'TN_THPT' ? 'TN THPT' : 'HSG'}</span>
                              <span>• {exam.total_points || 20}đ</span>
                              <span>• {exam.duration_minutes}p</span>
                              <span>• {exam.questions_count?.total || 0} câu</span>
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected ? 'border-emerald-400 bg-emerald-500 text-white' : 'border-slate-600'
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-2">
                  <label className="block font-bold text-xs text-slate-200">Phương thức phát đề</label>
                  <select
                    value={distributionMode}
                    onChange={(e) => setDistributionMode(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ROUND_ROBIN">Chia tuần tự xoay vòng (Cân bằng tuyệt đối)</option>
                    <option value="RANDOM">Chia ngẫu nhiên (Ưu tiên đề ít thí sinh)</option>
                    <option value="MANUAL">Học sinh tự chọn mã đề</option>
                  </select>
                </div>

                <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
                  <div className="font-bold text-slate-200 mb-1">Chế độ coi thi & Bảo mật điểm số</div>
                  <label className="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer">
                    <span className="text-slate-300 inline-flex items-center gap-1.5">
                      <Eye className="h-3.5 w-3.5 text-blue-400" />
                      Cho xem điểm sau khi nộp bài
                    </span>
                    <input
                      type="checkbox"
                      checked={showScore}
                      onChange={(e) => setShowScore(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-blue-600 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer">
                    <span className="text-slate-300 inline-flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                      Cho xem đáp án & lời giải chi tiết
                    </span>
                    <input
                      type="checkbox"
                      checked={showExplanation}
                      onChange={(e) => setShowExplanation(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-amber-500 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer">
                    <span className="text-slate-300 inline-flex items-center gap-1.5">
                      <Code2 className="h-3.5 w-3.5 text-emerald-400" />
                      Cho phép học sinh chạy thử Code (IDE)
                    </span>
                    <input
                      type="checkbox"
                      checked={allowRunCode}
                      onChange={(e) => setAllowRunCode(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-900/80 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          {sittingToEdit ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl hover:bg-red-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              <span>Xóa ca thi</span>
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-400 bg-slate-900 border border-slate-700 rounded-xl hover:text-white cursor-pointer"
            >
              Hủy
            </button>
            <button
              form="createSittingForm"
              type="submit"
              disabled={isSubmitting || selectedExams.length === 0 || timeValidation.endBeforeStart}
              className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 shadow-lg cursor-pointer"
            >
              {isSubmitting ? 'Đang lưu...' : sittingToEdit ? 'Lưu Thay Đổi' : 'Khởi tạo Ca Thi'}
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="Xóa Ca Thi"
        message={`Thầy/Cô có chắc chắn muốn xóa Ca thi "${sittingToEdit?.name || ''}" không? Các đề thi liên kết vẫn được giữ nguyên an toàn trong Ngân hàng đề.`}
        confirmText="Xóa Ca Thi"
        cancelText="Hủy"
        isDestructive
        onConfirm={executeDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
}
