import React from 'react';
import { ExamAnalyticsData } from '../../types';
import { Printer, X } from 'lucide-react';

interface Props {
  data: ExamAnalyticsData;
  selectedSchool: string;
  selectedClass: string;
  onClose: () => void;
}

export const ExamOfficialReportPrintModal: React.FC<Props> = ({
  data,
  selectedSchool,
  selectedClass,
  onClose,
}) => {
  const today = new Date();
  const dateStr = `Ngày ${String(today.getDate()).padStart(2, '0')} tháng ${String(today.getMonth() + 1).padStart(2, '0')} năm ${today.getFullYear()}`;
  const submittedStudents = (data.per_student_scores || [])
    .filter((s) => s.status === 'SUBMITTED' || s.status === 'LOCKED_VIOLATION')
    .sort((a, b) => (b.total_score ?? -1) - (a.total_score ?? -1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:static print:bg-white print:p-0">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #official-print-sheet, #official-print-sheet * { visibility: visible; }
          #official-print-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            box-shadow: none !important;
            border: none !important;
            background: #fff !important;
            color: #000 !important;
            padding: 16px !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col max-h-[92vh] print:max-h-none print:border-none print:shadow-none">
        {/* Toolbar (hidden on print) */}
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-800 shrink-0">
          <div className="text-sm font-bold text-white">Xem trước Biên bản Tổng hợp Kết quả (Khổ A4)</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              In Biên bản / Lưu PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước in"
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="overflow-y-auto p-6 bg-slate-800/60 print:p-0 print:bg-white">
          <div
            id="official-print-sheet"
            className="mx-auto bg-white text-black p-8 shadow-lg max-w-[210mm] min-h-[260mm] text-[12px] leading-relaxed"
            style={{ fontFamily: "'Times New Roman', serif" }}
          >
            {/* Header Quốc hiệu */}
            <div className="grid grid-cols-2 gap-4 text-center mb-5">
              <div>
                <div className="uppercase font-bold text-[12px]">HỘI ĐỒNG THI TRỰC TUYẾN</div>
                <div className="uppercase font-bold text-[11px] underline underline-offset-4">
                  {selectedSchool !== 'ALL' ? selectedSchool : 'CỤM TRƯỜNG THPT'}
                </div>
              </div>
              <div>
                <div className="uppercase font-bold text-[12px]">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="font-bold text-[12px] underline underline-offset-4">Độc lập - Tự do - Hạnh phúc</div>
                <div className="italic text-[11px] mt-1">{dateStr}</div>
              </div>
            </div>

            <div className="text-center mb-5">
              <h1 className="text-[16px] font-bold uppercase">BIÊN BẢN TỔNG HỢP KẾT QUẢ KỲ THI</h1>
              <div className="font-bold text-[13px] mt-1">{data.exam_title}</div>
              <div className="italic text-[11px] mt-0.5">
                Phạm vi lọc: {selectedSchool === 'ALL' ? 'Tất cả các trường' : selectedSchool} • Lớp:{' '}
                {selectedClass === 'ALL' ? 'Tất cả các lớp' : selectedClass} • Thang điểm: {data.max_scale}
              </div>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-4 gap-2 border border-black p-2.5 mb-4 text-center text-[11px]">
              <div>
                <div className="font-bold">Tổng số bài nộp</div>
                <div className="text-[14px] font-bold">{data.total_submissions}</div>
              </div>
              <div>
                <div className="font-bold">Điểm trung bình</div>
                <div className="text-[14px] font-bold">{data.average_score.toFixed(2)}</div>
              </div>
              <div>
                <div className="font-bold">Điểm cao nhất</div>
                <div className="text-[14px] font-bold">{data.highest_score.toFixed(2)}</div>
              </div>
              <div>
                <div className="font-bold">Điểm thấp nhất</div>
                <div className="text-[14px] font-bold">{data.lowest_score.toFixed(2)}</div>
              </div>
            </div>

            {/* Schools Comparison Table if multiple */}
            {data.schools_comparison && data.schools_comparison.length > 1 && (
              <div className="mb-5">
                <div className="font-bold uppercase text-[12px] mb-1.5">I. Tổng hợp đối sánh theo đơn vị trường</div>
                <table className="w-full border-collapse border border-black text-[11px]">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black px-2 py-1 text-center">STT</th>
                      <th className="border border-black px-2 py-1 text-left">Trường</th>
                      <th className="border border-black px-2 py-1 text-center">Số TS</th>
                      <th className="border border-black px-2 py-1 text-center">Điểm TB</th>
                      <th className="border border-black px-2 py-1 text-center">Cao nhất</th>
                      <th className="border border-black px-2 py-1 text-center">Nhất/Nhì/Ba/KK</th>
                      <th className="border border-black px-2 py-1 text-center">Tổng giải</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.schools_comparison.map((sc, idx) => (
                      <tr key={sc.school_name}>
                        <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-2 py-1">{sc.school_name}</td>
                        <td className="border border-black px-2 py-1 text-center">{sc.total_submissions}</td>
                        <td className="border border-black px-2 py-1 text-center">{sc.average_score.toFixed(2)}</td>
                        <td className="border border-black px-2 py-1 text-center">{sc.highest_score.toFixed(2)}</td>
                        <td className="border border-black px-2 py-1 text-center">
                          {sc.first_count}/{sc.second_count}/{sc.third_count}/{sc.honorable_count}
                        </td>
                        <td className="border border-black px-2 py-1 text-center font-bold">{sc.total_awards}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Candidate Results Table */}
            <div className="mb-8">
              <div className="font-bold uppercase text-[12px] mb-1.5">
                {data.schools_comparison && data.schools_comparison.length > 1
                  ? 'II. Danh sách kết quả thí sinh chi tiết'
                  : 'Danh sách kết quả thí sinh chi tiết'}
              </div>
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-black px-1.5 py-1 text-center">STT</th>
                    <th className="border border-black px-1.5 py-1 text-center">SBD</th>
                    <th className="border border-black px-2 py-1 text-left">Họ và tên</th>
                    <th className="border border-black px-2 py-1 text-left">Trường</th>
                    <th className="border border-black px-1.5 py-1 text-center">Lớp</th>
                    <th className="border border-black px-1.5 py-1 text-center">Điểm</th>
                    <th className="border border-black px-1.5 py-1 text-center">Hạng</th>
                    <th className="border border-black px-1.5 py-1 text-center">Giải thưởng</th>
                  </tr>
                </thead>
                <tbody>
                  {submittedStudents.map((st, idx) => (
                    <tr key={`${st.student_id}-${idx}`}>
                      <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-1.5 py-1 text-center">{st.student_code || '—'}</td>
                      <td className="border border-black px-2 py-1">{st.student_name}</td>
                      <td className="border border-black px-2 py-1">{st.student_school || 'THPT Quất Lâm'}</td>
                      <td className="border border-black px-1.5 py-1 text-center">{st.student_class}</td>
                      <td className="border border-black px-1.5 py-1 text-center font-bold">
                        {st.total_score !== null ? st.total_score.toFixed(2) : '—'}
                      </td>
                      <td className="border border-black px-1.5 py-1 text-center">
                        {st.rank_overall ?? idx + 1}
                      </td>
                      <td className="border border-black px-1.5 py-1 text-center">
                        {st.award_label && st.award_label !== '—' ? st.award_label : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 text-center mt-8">
              <div>
                <div className="font-bold uppercase">THƯ KÝ / GIÁO VIÊN COI THI</div>
                <div className="italic text-[11px]">(Ký và ghi rõ họ tên)</div>
                <div className="h-16" />
              </div>
              <div>
                <div className="font-bold uppercase">CHỦ TỊCH HỘI ĐỒNG / HIỆU TRƯỞNG</div>
                <div className="italic text-[11px]">(Ký, ghi rõ họ tên và đóng dấu)</div>
                <div className="h-16" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
