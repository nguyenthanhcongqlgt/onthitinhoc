import React, { useState, useEffect } from 'react';
import { ExamInfo, ExamScope, ClassRoom, SchoolItem } from '../../types';
import { examsApi, classApi, authApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Send,
  X,
  Users,
  Clock,
  KeyRound,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Layers,
  Code2,
  Building2,
  Globe,
  Shuffle,
  Search,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DateTimePickerField,
  parseLocalDateTimeValue,
  toLocalDateTimeValue,
} from '../common/DateTimePickerField';

interface AssignExamModalProps {
  exam: ExamInfo;
  isOpen: boolean;
  onClose: () => void;
  onAssigned: () => void;
}

const formatDatetimeForInput = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const AssignExamModal: React.FC<AssignExamModalProps> = ({
  exam,
  isOpen,
  onClose,
  onAssigned,
}) => {
  const { user } = useAuth();
  const creatorSchool = exam.creator_school || user?.school || 'THPT Quất Lâm';

  const [examScope, setExamScope] = useState<ExamScope>(exam.exam_scope || 'SCHOOL');
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<number[]>(
    Array.isArray(exam.assigned_classrooms) ? exam.assigned_classrooms : []
  );
  const [assignedClasses, setAssignedClasses] = useState<string>(exam.assigned_classes || 'Toàn trường');

  // Inter-school state
  const [participatingSchools, setParticipatingSchools] = useState<string[]>(() => {
    const base = Array.isArray(exam.participating_schools) ? exam.participating_schools : [];
    return base.length > 0 ? base : [creatorSchool];
  });
  const [schoolSearch, setSchoolSearch] = useState<string>('');
  const [schoolResults, setSchoolResults] = useState<SchoolItem[]>([]);
  const [customSchoolInput, setCustomSchoolInput] = useState<string>('');

  const [accessCode, setAccessCode] = useState<string>(exam.access_code || '');
  const [maxAttempts, setMaxAttempts] = useState<number>(exam.max_attempts || 1);
  const [allowRunCode, setAllowRunCode] = useState<boolean>(exam.allow_run_code ?? true);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(exam.shuffle_questions ?? false);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(exam.shuffle_options ?? false);

  const [assignedStartTime, setAssignedStartTime] = useState<string>(formatDatetimeForInput(exam.assigned_start_time));
  const [assignedEndTime, setAssignedEndTime] = useState<string>(formatDatetimeForInput(exam.assigned_end_time));
  const [resultReleaseAt, setResultReleaseAt] = useState<string>(formatDatetimeForInput(exam.result_release_at));

  const [showScoreAfterTest, setShowScoreAfterTest] = useState<boolean>(exam.show_score_after_test ?? true);
  const [showExplanationAfterTest, setShowExplanationAfterTest] = useState<boolean>(exam.show_explanation_after_test ?? true);
  const [branchMode, setBranchMode] = useState<'SINGLE' | 'BOTH'>(exam.branch_mode || 'SINGLE');

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    classApi
      .getClasses()
      .then((classes) => setClassRooms(classes || []))
      .catch((err) => console.error('Error loading classes for assignment', err));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || examScope !== 'INTER_SCHOOL') return;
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
  }, [isOpen, examScope, schoolSearch]);

  if (!isOpen) return null;

  const toggleClassroom = (cr: ClassRoom) => {
    setSelectedClassroomIds((prev) => {
      const exists = prev.includes(cr.id);
      const nextIds = exists ? prev.filter((id) => id !== cr.id) : [...prev, cr.id];
      const names = classRooms
        .filter((c) => nextIds.includes(c.id))
        .map((c) => c.name);
      setAssignedClasses(names.length > 0 ? names.join(', ') : '');
      return nextIds;
    });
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

  const handleSaveAssignment = async (assignState: boolean) => {
    setIsSaving(true);
    setErrorMsg('');

    try {
      const finalSchools =
        examScope === 'INTER_SCHOOL'
          ? Array.from(new Set([creatorSchool, ...participatingSchools].filter(Boolean)))
          : [creatorSchool];

      const finalAssignedClasses =
        examScope === 'SCHOOL'
          ? 'Toàn trường'
          : examScope === 'INTER_SCHOOL'
          ? assignedClasses.trim() || 'Liên trường'
          : assignedClasses.trim();

      await examsApi.assignExam(exam.id, {
        is_assigned: assignState,
        exam_scope: examScope,
        participating_schools: finalSchools,
        assigned_classroom_ids: examScope === 'CLASS' ? selectedClassroomIds : [],
        assigned_classes: finalAssignedClasses,
        assigned_start_time: assignedStartTime ? new Date(assignedStartTime).toISOString() : null,
        assigned_end_time: assignedEndTime ? new Date(assignedEndTime).toISOString() : null,
        result_release_at: resultReleaseAt ? new Date(resultReleaseAt).toISOString() : null,
        max_attempts: maxAttempts,
        shuffle_questions: shuffleQuestions,
        shuffle_options: shuffleOptions,
        allow_run_code: allowRunCode,
        branch_mode: branchMode,
        show_score_after_test: showScoreAfterTest,
        show_explanation_after_test: showExplanationAfterTest,
        access_code: accessCode,
        access_type: accessCode ? 'PROTECTED' : 'PUBLIC',
      });
      toast.success(assignState ? 'Đã lưu cấu hình giao đề thi!' : 'Đã thu hồi đề thi.');
      onAssigned();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Có lỗi xảy ra khi cập nhật trạng thái giao đề.');
    } finally {
      setIsSaving(false);
    }
  };

  const scopeOptions: Array<{
    key: ExamScope;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'SCHOOL',
      title: 'Toàn trường',
      desc: `Tất cả học sinh thuộc ${creatorSchool}`,
      icon: <Building2 className="h-4 w-4" />,
    },
    {
      key: 'CLASS',
      title: 'Theo Lớp / Đội tuyển',
      desc: 'Chỉ học sinh thuộc các lớp được chọn',
      icon: <Users className="h-4 w-4" />,
    },
    {
      key: 'INTER_SCHOOL',
      title: 'Liên trường / Cụm',
      desc: 'Mở cho nhiều trường THPT tham gia',
      icon: <Globe className="h-4 w-4" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-800 bg-slate-950 shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 p-6 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 shadow-md">
              <Send className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">GIAO ĐỀ THI & PHẠM VI TỔ CHỨC</h3>
              <p className="text-xs text-slate-400">
                Thiết lập phạm vi trường/lớp, trộn đề, hẹn giờ mở đề và công bố điểm
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng hộp thoại giao đề"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Exam Preview Summary */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-1 text-xs">
            <div className="font-bold text-slate-200 line-clamp-1">{exam.title}</div>
            <div className="text-slate-400 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-blue-400" /> {exam.duration_minutes} phút
              </span>
              <span>•</span>
              <span>{exam.questions_count?.total || 0} câu hỏi</span>
              <span>•</span>
              <span className={exam.is_assigned ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                {exam.is_assigned ? 'Đang giao đề' : 'Bản nháp'}
              </span>
            </div>
          </div>

          {/* 3-Card Exam Scope Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-200">
              Phạm vi giao đề thi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {scopeOptions.map((opt) => {
                const active = examScope === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setExamScope(opt.key)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-950/40 ring-1 ring-emerald-500 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className={`flex items-center justify-between mb-1 font-bold text-xs ${active ? 'text-emerald-300' : 'text-slate-300'}`}>
                      <span className="inline-flex items-center gap-1.5">
                        {opt.icon}
                        {opt.title}
                      </span>
                      {active && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                    </div>
                    <p className="text-[11px] leading-snug text-slate-400">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope-Specific Controls */}
          {examScope === 'CLASS' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200 inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-blue-400" />
                  Chọn Lớp / Đội tuyển được làm bài
                </span>
                <span className="text-[11px] text-slate-400">
                  Đã chọn {selectedClassroomIds.length} lớp
                </span>
              </div>

              {classRooms.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                  {classRooms.map((cr) => {
                    const checked = selectedClassroomIds.includes(cr.id);
                    return (
                      <label
                        key={cr.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-500/60 bg-blue-950/40 text-blue-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleClassroom(cr)}
                            className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="font-semibold truncate">{cr.name}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {cr.students_count} HS
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">Chưa có lớp học nào. Nhập tên lớp thủ công bên dưới:</p>
              )}

              <input
                type="text"
                value={assignedClasses}
                onChange={(e) => setAssignedClasses(e.target.value)}
                placeholder="Hoặc nhập tên lớp (phân cách dấu phẩy: 12A1, 12A2...)"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          {examScope === 'INTER_SCHOOL' && (
            <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-200 inline-flex items-center gap-1.5">
                  <Globe className="h-4 w-4 text-indigo-400" />
                  Danh sách Trường tham gia ({participatingSchools.length})
                </span>
                <span className="text-[10px] text-slate-400">Luôn bao gồm trường tạo đề</span>
              </div>

              {/* Selected school chips */}
              <div className="flex flex-wrap gap-1.5">
                {participatingSchools.map((s) => {
                  const isHost = s.toLowerCase() === creatorSchool.toLowerCase();
                  return (
                    <span
                      key={s}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        isHost
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                      }`}
                    >
                      {s}
                      {isHost ? (
                        <span className="text-[9px] uppercase text-emerald-400">(Chủ trì)</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSchool(s)}
                          aria-label={`Bỏ chọn ${s}`}
                          className="ml-0.5 text-indigo-300 hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>

              {/* Search Schools */}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                  placeholder="Tìm kiếm trường THPT theo tên (vd: Giao Thủy, Lê Hồng Phong...)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {schoolResults.length > 0 && (
                <div className="max-h-36 overflow-y-auto custom-scrollbar grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                  {schoolResults.map((sc) => {
                    const selected = participatingSchools.some(
                      (p) => p.toLowerCase() === sc.name.toLowerCase()
                    );
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => toggleSchool(sc.name)}
                        className={`text-left rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer ${
                          selected
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200 font-semibold'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="truncate">{sc.name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{sc.province_name}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Custom School Add */}
              <div className="flex gap-2">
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
                  placeholder="Hoặc nhập tên trường ngoài danh mục..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSchool}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm
                </button>
              </div>
            </div>
          )}

          {/* Options Grid: Password & Max Attempts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 font-semibold mb-1 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                Mật khẩu vào thi (Tùy chọn)
              </label>
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Để trống nếu không cần"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 font-semibold mb-1 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-indigo-400" />
                Số lần làm bài tối đa
              </label>
              <select
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              >
                <option value={1}>1 lần duy nhất</option>
                <option value={2}>2 lần</option>
                <option value={3}>3 lần</option>
                <option value={99}>Không giới hạn</option>
              </select>
            </div>
          </div>

          {/* Scheduled Release Times */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-blue-400" />
                Hẹn giờ mở đề, hạn chót &amp; công bố điểm
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    now.setSeconds(0, 0);
                    setAssignedStartTime(toLocalDateTimeValue(now));
                  }}
                  className="px-2 py-0.5 rounded-lg border border-blue-500/35 bg-blue-500/15 hover:bg-blue-500/25 text-[10px] font-bold text-blue-300 transition-colors cursor-pointer"
                >
                  Mở ngay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const dur = Number(exam.duration_minutes) || 45;
                    const base = parseLocalDateTimeValue(assignedStartTime) || new Date();
                    if (!assignedStartTime) {
                      const s = new Date(base);
                      s.setSeconds(0, 0);
                      setAssignedStartTime(toLocalDateTimeValue(s));
                    }
                    const end = new Date(base.getTime() + (dur + 10) * 60 * 1000);
                    end.setSeconds(0, 0);
                    setAssignedEndTime(toLocalDateTimeValue(end));
                  }}
                  className="px-2 py-0.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-[10px] font-bold text-indigo-300 transition-colors cursor-pointer"
                >
                  Hạn chót +{(Number(exam.duration_minutes) || 45) + 10}p
                </button>
                {assignedEndTime && (
                  <button
                    type="button"
                    onClick={() => setResultReleaseAt(assignedEndTime)}
                    className="px-2 py-0.5 rounded-lg border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 text-[10px] font-bold text-amber-300 transition-colors cursor-pointer"
                  >
                    Công bố khi hết giờ
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <DateTimePickerField
                label="Giờ mở đề"
                value={assignedStartTime}
                onChange={setAssignedStartTime}
                placeholder="Chọn ngày & giờ mở..."
                helperText="Trống = mở ngay"
              />

              <DateTimePickerField
                label="Hạn chót nộp bài"
                value={assignedEndTime}
                onChange={setAssignedEndTime}
                minValue={assignedStartTime || undefined}
                placeholder="Chọn ngày & giờ kết thúc..."
                helperText="Trống = không giới hạn"
                presets={[
                  {
                    label: `+${Number(exam.duration_minutes) || 45}p (đúng giờ đề)`,
                    getValue: () => {
                      const base = parseLocalDateTimeValue(assignedStartTime) || new Date();
                      const d = new Date(base.getTime() + (Number(exam.duration_minutes) || 45) * 60 * 1000);
                      d.setSeconds(0, 0);
                      return toLocalDateTimeValue(d);
                    },
                  },
                  {
                    label: `+${(Number(exam.duration_minutes) || 45) + 10}p (+10p dự phòng)`,
                    getValue: () => {
                      const base = parseLocalDateTimeValue(assignedStartTime) || new Date();
                      const d = new Date(base.getTime() + ((Number(exam.duration_minutes) || 45) + 10) * 60 * 1000);
                      d.setSeconds(0, 0);
                      return toLocalDateTimeValue(d);
                    },
                  },
                  {
                    label: 'Cuối ngày 23:55',
                    getValue: () => {
                      const base = parseLocalDateTimeValue(assignedStartTime) || new Date();
                      base.setHours(23, 55, 0, 0);
                      return toLocalDateTimeValue(base);
                    },
                  },
                ]}
              />
            </div>

            <DateTimePickerField
              label="Giờ công bố điểm"
              accent="amber"
              value={resultReleaseAt}
              onChange={setResultReleaseAt}
              minValue={assignedEndTime || assignedStartTime || undefined}
              placeholder="Chọn thời điểm công bố điểm (tùy chọn)..."
              helperText="Khóa điểm tới đúng giờ này"
              presets={[
                ...(assignedEndTime
                  ? [
                      {
                        label: 'Ngay khi hết giờ',
                        getValue: () => assignedEndTime,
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
          </div>

          {/* Part II Branch Mode Configuration (CS vs ICT) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
            <span className="font-bold text-slate-300 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-indigo-400" />
              Tùy chọn Phân nhánh Phần II (CS & ICT)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBranchMode('SINGLE')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  branchMode === 'SINGLE'
                    ? 'border-indigo-500 bg-indigo-950/40 text-white ring-1 ring-indigo-500 shadow-sm'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-xs text-indigo-300 mb-1">
                  <span>1) Chỉ làm CS hoặc ICT</span>
                  {branchMode === 'SINGLE' && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Học sinh chọn 1 trong 2 chuyên đề (CS hoặc ICT). Khóa cứng sau khi chọn.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setBranchMode('BOTH')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  branchMode === 'BOTH'
                    ? 'border-indigo-500 bg-indigo-950/40 text-white ring-1 ring-indigo-500 shadow-sm'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-xs text-indigo-300 mb-1">
                  <span>2) Được làm cả CS & ICT</span>
                  {branchMode === 'BOTH' && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Học sinh làm cả 2 chuyên đề CS và ICT trong cùng thời gian thi.
                </p>
              </button>
            </div>
          </div>

          {/* Anti-cheat Shuffle + Score & Explanation View Permissions */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
            <span className="font-bold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Trộn đề chống gian lận & Hiển thị kết quả
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Shuffle className="h-3.5 w-3.5 text-blue-400" />
                  Đảo thứ tự câu hỏi
                </span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Shuffle className="h-3.5 w-3.5 text-indigo-400" />
                  Đảo đáp án A/B/C/D (Phần I)
                </span>
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </label>
            </div>
            <p className="text-[10px] text-slate-500">
              * Hệ thống luôn giữ nguyên thứ tự các ý a, b, c, d của câu hỏi Đúng/Sai (Phần II).
            </p>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                <span className="text-slate-300">Cho phép học sinh xem điểm số sau khi nộp bài</span>
                <input
                  type="checkbox"
                  checked={showScoreAfterTest}
                  onChange={(e) => setShowScoreAfterTest(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                <span className="text-slate-300">Cho phép học sinh xem đáp án chi tiết sau khi nộp bài</span>
                <input
                  type="checkbox"
                  checked={showExplanationAfterTest}
                  onChange={(e) => setShowExplanationAfterTest(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Code2 className="h-3.5 w-3.5 text-emerald-400" />
                  Cho phép học sinh sử dụng tính năng Chạy thử Code (IDE)
                </span>
                <input
                  type="checkbox"
                  checked={allowRunCode}
                  onChange={(e) => setAllowRunCode(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="border-t border-slate-800 p-6 pt-4 flex items-center justify-between gap-3 shrink-0">
          {exam.is_assigned ? (
            <button
              type="button"
              onClick={() => handleSaveAssignment(false)}
              disabled={isSaving}
              className="flex items-center gap-1.5 rounded-xl border border-amber-600/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Thu hồi (Hủy giao)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
            >
              Để sau
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSaveAssignment(true)}
            disabled={isSaving}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-400 transition-all disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{isSaving ? 'Đang cập nhật...' : 'Xác Nhận Giao Đề Ngay'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
