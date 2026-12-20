import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ProvinceItem, SchoolItem } from '../types';
import { Home, GraduationCap, UserPlus, CheckCircle, AlertCircle, ArrowLeft, MapPin, Building2, BookOpen, Eye, EyeOff, Sparkles, KeyRound } from 'lucide-react';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { SearchableCombobox, ComboboxOption } from '../components/common/SearchableCombobox';

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, acceptAuthTokens } = useAuth();

  const inviteClassCode = (searchParams.get('class_code') || '').trim();
  const inviteRoomCode = (searchParams.get('room_code') || '').trim();

  useEffect(() => {
    if (user) {
      if (user.role === 'STUDENT') {
        navigate(inviteRoomCode ? `/dashboard?code=${encodeURIComponent(inviteRoomCode)}&auto=true` : '/dashboard');
      } else {
        navigate('/teacher');
      }
    }
  }, [user, navigate, inviteRoomCode]);

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirm_password: '',
    full_name: '',
    role: 'STUDENT' as 'STUDENT' | 'TEACHER',
    phone_number: '',
    province: 'Tỉnh Ninh Bình',
    school: 'THPT Quất Lâm',
    class_name: '',
    student_id: '',
    class_code: inviteClassCode,
  });

  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>([]);
  const [emailStatus, setEmailStatus] = useState<'idle' | 'available' | 'taken'>('idle');

  // Province -> School cascading combobox states
  const [provinces, setProvinces] = useState<ProvinceItem[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>('37'); // Mặc định Tỉnh Ninh Bình (mới)
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [schoolTypeFilter, setSchoolTypeFilter] = useState<'THPT_ONLY' | 'ALL'>('THPT_ONLY');
  const [isLoadingProvinces, setIsLoadingProvinces] = useState<boolean>(false);
  const [isLoadingSchools, setIsLoadingSchools] = useState<boolean>(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordStrength = useMemo(() => {
    const p = formData.password;
    if (!p) return null;
    let score = 0;
    if (p.length >= 6) score++;
    if (p.length >= 8) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/[0-9]/.test(p) || /[^A-Za-z0-9]/.test(p)) score++;
    if (score <= 1) return { label: 'Yếu (nên >= 8 ký tự)', color: 'bg-red-500', text: 'text-red-400', bars: 1 };
    if (score === 2) return { label: 'Trung bình', color: 'bg-amber-500', text: 'text-amber-400', bars: 2 };
    if (score === 3) return { label: 'Khá mạnh', color: 'bg-blue-500', text: 'text-blue-400', bars: 3 };
    return { label: 'Mạnh', color: 'bg-emerald-500', text: 'text-emerald-400', bars: 4 };
  }, [formData.password]);

  // Load 34 official merged provinces
  useEffect(() => {
    let active = true;
    setIsLoadingProvinces(true);
    authApi
      .getProvinces()
      .then((res) => {
        if (!active) return;
        setProvinces(res.results || []);
      })
      .catch((err) => console.error('Failed to load provinces:', err))
      .finally(() => active && setIsLoadingProvinces(false));
    return () => {
      active = false;
    };
  }, []);

  // Load schools whenever selectedProvinceCode or schoolTypeFilter changes
  useEffect(() => {
    if (!selectedProvinceCode) {
      setSchools([]);
      return;
    }
    let active = true;
    setIsLoadingSchools(true);
    authApi
      .getSchools({
        province: selectedProvinceCode,
        school_type: schoolTypeFilter,
        limit: 500,
      })
      .then((res) => {
        if (!active) return;
        setSchools(res.results || []);
      })
      .catch((err) => console.error('Failed to load schools:', err))
      .finally(() => active && setIsLoadingSchools(false));
    return () => {
      active = false;
    };
  }, [selectedProvinceCode, schoolTypeFilter]);

  // Debounced username & email availability + smart username suggestion
  useEffect(() => {
    const u = formData.username.trim();
    const em = formData.email.trim();
    const fn = formData.full_name.trim();
    if (!u && !em && !fn) {
      setUsernameStatus('idle');
      setEmailStatus('idle');
      setUsernameSuggestions([]);
      return;
    }
    if (u) setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await authApi.checkUsernameAvailability({
          username: u || undefined,
          email: em || undefined,
          full_name: fn || undefined,
        });
        if (u) {
          setUsernameStatus(res.username_available ? 'available' : 'taken');
        } else {
          setUsernameStatus('idle');
        }
        if (em) {
          setEmailStatus(res.email_available === false ? 'taken' : 'available');
        } else {
          setEmailStatus('idle');
        }
        if (Array.isArray(res.suggestions) && res.suggestions.length > 0) {
          setUsernameSuggestions(res.suggestions);
        } else if (res.suggested_username) {
          setUsernameSuggestions([res.suggested_username]);
        } else {
          setUsernameSuggestions([]);
        }
      } catch {
        setUsernameStatus('idle');
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [formData.username, formData.email, formData.full_name]);

  const provinceOptions: ComboboxOption[] = useMemo(
    () =>
      provinces.map((p) => {
        const mergedNote =
          p.merged_from && p.merged_from.length > 1
            ? `Hợp nhất: ${p.merged_from.join(', ')}`
            : p.province_type;
        return {
          value: p.code,
          label: p.name,
          subtitle: mergedNote,
          badge: `${p.schools_count} trường`,
          badgeClassName: 'bg-slate-800 text-slate-300 border-slate-700',
          searchKeywords: `${p.code} ${p.short_name} ${(p.merged_from || []).join(' ')}`,
        };
      }),
    [provinces]
  );

  const schoolOptions: ComboboxOption[] = useMemo(
    () =>
      schools.map((s) => {
        const subParts: string[] = [];
        if (s.old_name) subParts.push(`Tên cũ: ${s.old_name}`);
        if (s.old_province) subParts.push(s.old_province);
        if (s.district) subParts.push(s.district);
        return {
          value: s.name,
          label: s.name,
          subtitle: subParts.join(' • '),
          badge:
            s.school_type === 'CHUYEN'
              ? 'Chuyên'
              : s.school_type === 'GDTX'
              ? 'GDTX'
              : undefined,
          badgeClassName:
            s.school_type === 'CHUYEN'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
              : 'bg-slate-800 text-slate-400 border-slate-700',
          searchKeywords: `${s.moet_code} ${s.old_name} ${s.old_province} ${s.district} ${s.address}`,
        };
      }),
    [schools]
  );

  const handleProvinceChange = (provCode: string) => {
    setSelectedProvinceCode(provCode);
    const provObj = provinces.find((p) => p.code === provCode);
    setFormData((prev) => ({
      ...prev,
      province: provObj ? provObj.name : '',
      school: '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!formData.province.trim()) {
      setError('Vui lòng chọn Tỉnh / Thành phố!');
      return;
    }

    if (!formData.school.trim()) {
      setError('Vui lòng chọn hoặc nhập tên Trường!');
      return;
    }

    if (formData.role === 'TEACHER' && !formData.phone_number.trim()) {
      setError('Giáo viên vui lòng nhập Số điện thoại để Super Admin xác minh tài khoản!');
      return;
    }

    if (formData.password !== formData.confirm_password) {
      setError('Mật khẩu xác nhận không khớp!');
      return;
    }

    if (usernameStatus === 'taken') {
      setError('Tên đăng nhập đã tồn tại. Vui lòng chọn tên khác hoặc bấm gợi ý bên dưới.');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        ...formData,
        class_code: formData.role === 'STUDENT' ? formData.class_code.trim() : '',
      };
      const res = await authApi.register(payload);
      if (formData.role === 'STUDENT' && res.access && res.user) {
        const classNote = res.joined_class_name ? ` Đã tự động tham gia lớp "${res.joined_class_name}".` : '';
        setSuccessMsg((res.message || 'Đăng ký thành công!') + classNote + ' Đang đăng nhập...');
        acceptAuthTokens(res.access, res.refresh || '', res.user);
        setTimeout(() => {
          if (inviteRoomCode) {
            navigate(`/dashboard?code=${encodeURIComponent(inviteRoomCode)}&auto=true`);
          } else {
            navigate('/dashboard');
          }
        }, 900);
      } else {
        setSuccessMsg((res.message || 'Đăng ký thành công!') + ' Đang chuyển sang trang Đăng nhập...');
        setTimeout(() => {
          navigate('/login');
        }, 2500);
      }
    } catch (err: any) {
      console.error(err);
      const data = err.response?.data;
      if (data) {
        const firstErr = Object.values(data)[0];
        setError(Array.isArray(firstErr) ? firstErr[0] : String(firstErr));
      } else {
        setError('Đăng ký thất bại. Vui lòng thử lại.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative">
      {/* Top Bar Actions */}
      <div className="absolute top-4 left-4 z-30">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-950/70 px-3.5 py-2 text-xs font-bold text-blue-300 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
          title="Về Trang Chủ hệ thống"
        >
          <Home className="h-4 w-4" />
          <span>Trang Chủ</span>
        </Link>
      </div>
      <div className="absolute top-4 right-4 z-30">
        <ThemeToggle />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 shadow-lg">
          <GraduationCap className="h-8 w-8 text-white" />
        </div>
        <h2 className="mt-3 text-lg sm:text-2xl font-extrabold text-white">WEB APP ÔN THI TRẮC NGHIỆM HSG - TỐT NGHIỆP MÔN TIN HỌC</h2>
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-400 mt-1">
          NỀN TẢNG THI TRỰC TUYẾN LIÊN TRƯỜNG • CHUẨN GDPT 2018
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="rounded-3xl border border-slate-800 bg-slate-950/70 backdrop-blur-xl p-8 shadow-2xl">
          {(inviteClassCode || inviteRoomCode) && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3.5 text-xs text-indigo-200">
              <KeyRound className="h-4 w-4 shrink-0 text-indigo-400 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">Bạn đang đăng ký qua liên kết mời tham gia thi</p>
                <p className="text-[11px] text-indigo-300/90">
                  {inviteClassCode && <>Mã lớp: <strong className="font-mono">{inviteClassCode}</strong> (tự động ghi danh sau khi tạo tài khoản). </>}
                  {inviteRoomCode && <>Mã phòng thi: <strong className="font-mono">{inviteRoomCode}</strong> (chuyển thẳng vào ca thi).</>}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
              <CheckCircle className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Role Selection */}
            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-2">Vai trò tài khoản</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, role: 'STUDENT' })}
                  className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition-all inline-flex items-center justify-center gap-2 cursor-pointer ${
                    formData.role === 'STUDENT'
                      ? 'border-blue-500 bg-blue-600/20 text-blue-300 ring-1 ring-blue-500'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  <span>Học sinh / HSG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, role: 'TEACHER' })}
                  className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition-all inline-flex items-center justify-center gap-2 cursor-pointer ${
                    formData.role === 'TEACHER'
                      ? 'border-indigo-500 bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Giáo viên bộ môn</span>
                </button>
              </div>
              {formData.role === 'TEACHER' && (
                <p className="mt-1.5 text-[11px] text-amber-400">
                  * Tài khoản Giáo viên sẽ ở trạng thái Chờ duyệt bởi Super Admin (Thầy Công).
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Họ và tên đầy đủ *</label>
                <input
                  type="text"
                  required
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="vd: Nguyễn Văn A"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-300">Tên đăng nhập *</label>
                  {usernameStatus === 'checking' && (
                    <span className="text-[10px] text-slate-400">Đang kiểm tra...</span>
                  )}
                  {usernameStatus === 'available' && (
                    <span className="text-[10px] text-emerald-400 font-semibold">Khả dụng</span>
                  )}
                  {usernameStatus === 'taken' && (
                    <span className="text-[10px] text-red-400 font-semibold">Đã được dùng</span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value.replace(/\s+/g, '') })}
                  placeholder="vd: nguyenvana"
                  className={`w-full rounded-xl border bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none ${
                    usernameStatus === 'taken'
                      ? 'border-red-500 focus:border-red-400'
                      : usernameStatus === 'available'
                      ? 'border-emerald-500/70 focus:border-emerald-400'
                      : 'border-slate-700 focus:border-blue-500'
                  }`}
                />
              </div>
            </div>

            {usernameSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 -mt-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                  <Sparkles className="h-3 w-3 text-blue-400" />
                  Gợi ý nhanh:
                </span>
                {usernameSuggestions.slice(0, 4).map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, username: sug }))}
                    className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-300 hover:bg-blue-500/25 transition-colors cursor-pointer"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-300">Email</label>
                  {emailStatus === 'taken' && (
                    <span className="text-[10px] text-red-400 font-semibold">Email đã đăng ký</span>
                  )}
                </div>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="email@domain.com"
                  className={`w-full rounded-xl border bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none ${
                    emailStatus === 'taken' ? 'border-red-500' : 'border-slate-700 focus:border-blue-500'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Số điện thoại {formData.role === 'TEACHER' ? '*' : '(tuỳ chọn)'}
                </label>
                <input
                  type="text"
                  required={formData.role === 'TEACHER'}
                  value={formData.phone_number}
                  onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
                  placeholder="0987654321"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Cascading Province (34 merged provinces) -> School Combobox */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="reg-province" className="block text-xs font-semibold text-slate-300">
                    Tỉnh / Thành phố (34 tỉnh mới) *
                  </label>
                </div>
                <SearchableCombobox
                  id="reg-province"
                  options={provinceOptions}
                  value={selectedProvinceCode}
                  onChange={handleProvinceChange}
                  isLoading={isLoadingProvinces}
                  placeholder="Chọn Tỉnh / Thành phố..."
                  searchPlaceholder="Tìm tỉnh mới hoặc tỉnh cũ (vd: Ninh Bình, Nam Định)..."
                  emptyText="Không tìm thấy tỉnh/thành phố phù hợp."
                  icon={<MapPin className="h-3.5 w-3.5 text-blue-400" />}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 gap-2">
                  <label htmlFor="reg-school" className="block text-xs font-semibold text-slate-300 truncate">
                    Trường THPT ({schools.length}) *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSchoolTypeFilter((prev) => (prev === 'THPT_ONLY' ? 'ALL' : 'THPT_ONLY'))
                    }
                    className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
                    title="Chuyển đổi hiển thị thêm các Trung tâm GDTX / GDNN-GDTX"
                  >
                    {schoolTypeFilter === 'THPT_ONLY' ? '+ Hiện thêm GDTX' : 'Chỉ hiện THPT'}
                  </button>
                </div>
                <SearchableCombobox
                  id="reg-school"
                  options={schoolOptions}
                  value={formData.school}
                  onChange={(val) => setFormData((prev) => ({ ...prev, school: val }))}
                  isLoading={isLoadingSchools}
                  disabled={!selectedProvinceCode}
                  allowCustom
                  customPromptPrefix="Dùng tên trường tự nhập"
                  placeholder={selectedProvinceCode ? 'Chọn trường THPT...' : 'Chọn Tỉnh/TP trước'}
                  searchPlaceholder="Tìm theo tên mới, tên cũ hoặc huyện (vd: Quất Lâm, Trần Hưng Đạo)..."
                  emptyText="Chưa có trường khớp — bạn có thể chọn dùng tên tự nhập bên dưới."
                  icon={<Building2 className="h-3.5 w-3.5 text-indigo-400" />}
                />
              </div>
            </div>

            {formData.role === 'STUDENT' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Lớp / Đội tuyển</label>
                  <input
                    type="text"
                    value={formData.class_name}
                    onChange={(e) => setFormData({ ...formData, class_name: e.target.value })}
                    placeholder="vd: 12A1"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Số báo danh (SBD)</label>
                  <input
                    type="text"
                    value={formData.student_id}
                    onChange={(e) => setFormData({ ...formData, student_id: e.target.value })}
                    placeholder="vd: QL-001"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Mã lớp (nếu có)</label>
                  <input
                    type="text"
                    value={formData.class_code}
                    onChange={(e) => setFormData({ ...formData, class_code: e.target.value.toUpperCase() })}
                    placeholder="vd: AB12CD"
                    className="w-full rounded-xl border border-indigo-500/40 bg-slate-900 px-3.5 py-2.5 text-xs font-mono text-indigo-200 placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Tổ chuyên môn / Khối dạy</label>
                  <input
                    type="text"
                    value={formData.class_name}
                    onChange={(e) => setFormData({ ...formData, class_name: e.target.value })}
                    placeholder="vd: Tổ Tin học"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Mã giáo viên (tuỳ chọn)</label>
                  <input
                    type="text"
                    value={formData.student_id}
                    onChange={(e) => setFormData({ ...formData, student_id: e.target.value })}
                    placeholder="vd: GV-TIN-01"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Mật khẩu *</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 pr-9 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </div>
                {passwordStrength && (
                  <div className="mt-1.5 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((bar) => (
                        <span
                          key={bar}
                          className={`h-1 rounded-full transition-colors ${
                            bar <= passwordStrength.bars ? passwordStrength.color : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <p className={`text-[11px] font-medium ${passwordStrength.text}`}>
                      Độ mạnh: {passwordStrength.label}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Xác nhận mật khẩu *</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={formData.confirm_password}
                    onChange={(e) => setFormData({ ...formData, confirm_password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 pr-9 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </div>
                {formData.confirm_password && formData.confirm_password !== formData.password && (
                  <p className="mt-1 text-[11px] text-red-400 font-medium">
                    Mật khẩu xác nhận chưa khớp.
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 px-4 text-xs font-bold text-white shadow-lg hover:bg-blue-500 transition-all disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {isLoading ? 'Đang tạo tài khoản...' : 'Đăng Ký Tài Khoản'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-400">
            <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-blue-400 hover:text-blue-300">
              <ArrowLeft className="h-3.5 w-3.5" /> Quay lại trang Đăng nhập
            </Link>
          </div>
        </div>

        {/* Footer Contact */}
        <div className="mt-8 text-center text-xs text-slate-500 max-w-sm mx-auto z-10">
          <p>Mọi thắc mắc và hỗ trợ kỹ thuật, vui lòng liên hệ:</p>
          <p className="mt-1 font-semibold text-slate-400">Zalo: 0988999303 (Thầy Công)</p>
        </div>
      </div>
    </div>
  );
};
