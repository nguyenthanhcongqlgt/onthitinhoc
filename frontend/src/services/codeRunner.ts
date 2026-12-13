/**
 * Code Runner Service
 * Executes code for HTML/CSS (Live Preview), SQL (SQLite WASM / sql.js),
 * Python, and C++ (via Judge0 Public CE API).
 */

import { SCHOOL_NAME } from '../config/constants';

export type PlaygroundLanguage = 'html-css' | 'sql' | 'python' | 'cpp';

export interface SqlTableColumnInfo {
  name: string;
  type: string;
  notnull: boolean;
  pk: boolean;
  defaultValue: string | null;
}

export interface SqlTableSnapshot {
  name: string;
  columns: SqlTableColumnInfo[];
  rows: any[][];
  totalRows: number;
  truncated: boolean;
}

export interface SqlDatabaseSnapshot {
  dbName: string;
  presetKey: string;
  tables: SqlTableSnapshot[];
}

export interface SqlResultTable {
  index: number;
  title?: string;
  columns: string[];
  rows: any[][];
  rowCount: number;
}

export interface ExecutionResult {
  success: boolean;
  stdout?: string;
  stderr?: string;
  compileOutput?: string;
  time?: string;
  memory?: number;
  tableData?: {
    columns: string[];
    rows: any[][];
    rowCount: number;
  };
  tableResults?: SqlResultTable[];
  error?: string;
  notice?: string;
}

// SQL Schema Presets for High School Practice
export const SQL_PRESETS: Record<string, { name: string; description: string; sql: string }> = {
  empty: {
    name: '➕ CSDL Trống (Tự tạo từ đầu theo SGK KNTT)',
    description: 'Cơ sở dữ liệu trắng tinh 100%, thích hợp thực hành lệnh CREATE DATABASE & CREATE TABLE',
    sql: '',
  },
  hoc_sinh: {
    name: 'Quản lý Học sinh & Điểm số (SGK Tin 12 - KNTT)',
    description: 'Bảng HOC_SINH và LOP chuẩn SGK Tin học 12 Kết nối tri thức',
    sql: `DROP TABLE IF EXISTS HOC_SINH;
DROP TABLE IF EXISTS LOP;

CREATE TABLE LOP (
    MaLop VARCHAR(10) PRIMARY KEY,
    TenLop VARCHAR(50),
    GVCN VARCHAR(50),
    PhongHoc VARCHAR(20)
);

INSERT INTO LOP VALUES
('12A1', 'Lớp 12A1 Tự nhiên', 'Thầy Nguyễn Văn An', 'P.201'),
('12A2', 'Lớp 12A2 Tin học', 'Cô Trần Thị Mai', 'P.202'),
('12A3', 'Lớp 12A3 Ứng dụng', 'Thầy Lê Hoàng Nam', 'P.203'),
('12A4', 'Lớp 12A4 Chuyên Anh', 'Cô Đỗ Thu Hà', 'P.204');

CREATE TABLE HOC_SINH (
    MaHS VARCHAR(10) PRIMARY KEY,
    HoTen VARCHAR(50),
    GioiTinh VARCHAR(5),
    NgaySinh DATE,
    MaLop VARCHAR(10),
    DiemToan REAL,
    DiemTin REAL,
    DiemAnh REAL,
    FOREIGN KEY (MaLop) REFERENCES LOP(MaLop)
);

INSERT INTO HOC_SINH VALUES
('HS01', 'Nguyễn Đức Anh', 'Nam', '2008-03-15', '12A1', 8.5, 9.5, 8.0),
('HS02', 'Trần Phương Linh', 'Nữ', '2008-07-22', '12A1', 9.0, 9.0, 9.5),
('HS03', 'Lê Tuấn Hưng', 'Nam', '2008-11-05', '12A2', 7.5, 8.5, 7.0),
('HS04', 'Phạm Quỳnh Nga', 'Nữ', '2008-01-19', '12A2', 9.5, 10.0, 9.0),
('HS05', 'Hoàng Gia Bảo', 'Nam', '2008-09-30', '12A3', 6.5, 8.0, 7.5),
('HS06', 'Vũ Thùy Dương', 'Nữ', '2008-05-12', '12A3', 8.0, 8.5, 8.5),
('HS07', 'Lê Khánh Huyền', 'Nữ', '2008-12-01', NULL, 9.0, 9.5, 9.0);`,
  },
  thu_vien: {
    name: 'Thư viện Trường học (SGK Tin 12)',
    description: 'Bảng SACH và PHIEU_MUON quản lý mượn trả sách',
    sql: `DROP TABLE IF EXISTS PHIEU_MUON;
DROP TABLE IF EXISTS SACH;

CREATE TABLE SACH (
    MaSach VARCHAR(10) PRIMARY KEY,
    TenSach VARCHAR(100),
    TacGia VARCHAR(50),
    TheLoai VARCHAR(30),
    NamXB INT,
    SoLuong INT
);

INSERT INTO SACH VALUES
('S01', 'Tin học 12 - Định hướng KHMT', 'Bộ GD&ĐT', 'Sách giáo khoa', 2024, 50),
('S02', 'Tin học 12 - Định hướng ICT', 'Bộ GD&ĐT', 'Sách giáo khoa', 2024, 45),
('S03', 'Cấu trúc dữ liệu và Giải thuật', 'Đỗ Xuân Lôi', 'Tin học', 2022, 20),
('S04', 'Nhập môn Lập trình Web với HTML/CSS', 'Phạm Hữu Cường', 'Lập trình', 2023, 30),
('S05', 'Lập trình Python cơ bản & nâng cao', 'Bùi Việt Hà', 'Lập trình', 2023, 35);

CREATE TABLE PHIEU_MUON (
    MaPhieu VARCHAR(10) PRIMARY KEY,
    MaHS VARCHAR(10),
    MaSach VARCHAR(10),
    NgayMuon DATE,
    NgayHenTra DATE,
    DaTra BOOLEAN
);

INSERT INTO PHIEU_MUON VALUES
('PM01', 'HS01', 'S01', '2025-02-10', '2025-02-24', 1),
('PM02', 'HS02', 'S03', '2025-02-12', '2025-02-26', 0),
('PM03', 'HS04', 'S04', '2025-02-15', '2025-03-01', 0);`,
  },
};

export interface CodeSampleTheory {
  concept: string;
  syntax?: string;
  keyPoints?: string[];
  examples?: Array<{
    label: string;
    code: string;
    secondaryCode?: string;
    note?: string;
  }>;
}

export interface CodeSampleItem {
  title: string;
  code: string;
  secondaryCode?: string;
  description: string;
  stdin?: string;
  theory?: CodeSampleTheory;
}

// Default Code Samples
export const CODE_SAMPLES: Record<PlaygroundLanguage, CodeSampleItem[]> = {
  'html-css': [
    {
      title: 'Thẻ Thông tin Học sinh (Profile Card)',
      description: 'Ví dụ bài tập thiết kế thẻ Card đẹp mắt với CSS Flexbox & Bo góc',
      theory: {
        concept:
          'HTML xây dựng cấu trúc nội dung (thẻ div, h2, p, button) theo mô hình hộp (Box Model), còn CSS dùng Flexbox (display: flex) và thuộc tính border-radius, box-shadow, padding để căn chỉnh bố cục và tạo giao diện hiện đại.',
        syntax: `<div class="ten-lop">Nội dung</div>\n.ten-lop { display: flex; justify-content: center; border-radius: 20px; }`,
        keyPoints: [
          'display: flex giúp các phần tử con xếp trên một hàng và dễ căn giữa với justify-content, align-items.',
          'border-radius làm bo tròn góc; box-shadow tạo đổ bóng nổi khối cho thẻ.',
          'Bộ chọn lớp (.btn:hover) đổi màu nền mượt mà khi di chuột vào nút bấm.',
        ],
        examples: [
          {
            label: 'Ví dụ 1: Đổi bố cục 3 cột bằng CSS Flexbox',
            code: `<div class="row">\n  <div class="box">Toán: 9.0</div>\n  <div class="box">Tin: 9.5</div>\n  <div class="box">Anh: 8.5</div>\n</div>`,
            secondaryCode: `.row { display: flex; gap: 12px; padding: 20px; }\n.box { flex: 1; background: #eff6ff; border: 1px solid #3b82f6; border-radius: 10px; padding: 14px; text-align: center; font-weight: bold; color: #1d4ed8; }`,
            note: 'Dùng gap tạo khoảng cách đều giữa các ô và flex: 1 để chia đều độ rộng.',
          },
        ],
      },
      code: `<div class="card">
  <div class="avatar">👨‍🎓</div>
  <h2>Nguyễn Đức Anh</h2>
  <p class="role">Học sinh Lớp 12A1 • ${SCHOOL_NAME}</p>
  <div class="stats">
    <div class="stat-item">
      <span class="label">Điểm Tin:</span>
      <span class="val">9.5</span>
    </div>
    <div class="stat-item">
      <span class="label">Xếp loại:</span>
      <span class="val badge">Xuất sắc</span>
    </div>
  </div>
  <button class="btn" onclick="alert('Chào bạn Đức Anh!')">Xem học bạ số</button>
</div>`,
      secondaryCode: `body {
  font-family: system-ui, -apple-system, sans-serif;
  background: linear-gradient(135deg, #1e293b, #0f172a);
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  margin: 0;
}

.card {
  background: #ffffff;
  border-radius: 20px;
  padding: 30px;
  max-width: 320px;
  text-align: center;
  box-shadow: 0 20px 30px -10px rgba(0,0,0,0.3);
}

.avatar {
  font-size: 56px;
  margin-bottom: 10px;
}

h2 {
  margin: 0 0 5px 0;
  color: #0f172a;
}

.role {
  color: #64748b;
  font-size: 13px;
  margin-bottom: 20px;
}

.stats {
  display: flex;
  justify-content: space-around;
  background: #f8fafc;
  padding: 12px;
  border-radius: 12px;
  margin-bottom: 20px;
}

.stat-item .label {
  display: block;
  font-size: 11px;
  color: #64748b;
}

.stat-item .val {
  font-size: 16px;
  font-weight: bold;
  color: #2563eb;
}

.badge {
  color: #16a34a !important;
}

.btn {
  background: #2563eb;
  color: white;
  border: none;
  padding: 10px 20px;
  border-radius: 10px;
  font-weight: bold;
  cursor: pointer;
  width: 100%;
  transition: background 0.2s;
}

.btn:hover {
  background: #1d4ed8;
}`,
    },
    {
      title: 'Bảng Thời khóa biểu (HTML Table)',
      description: 'Định dạng bảng thời khóa biểu với màu xen kẽ',
      theory: {
        concept:
          'Thẻ <table> kết hợp <thead> (phần đầu bảng), <tbody> (nội dung), <tr> (hàng), <th> (ô tiêu đề) và <td> (ô dữ liệu) dùng để trình bày dữ liệu dạng bảng biểu. CSS border-collapse: collapse gộp các đường viền đôi thành một đường viền gọn gàng.',
        syntax: `<table>\n  <thead><tr><th>Cột 1</th><th>Cột 2</th></tr></thead>\n  <tbody><tr><td>Dữ liệu 1</td><td>Dữ liệu 2</td></tr></tbody>\n</table>`,
        keyPoints: [
          'border-collapse: collapse là thuộc tính quan trọng để bảng không bị đường viền kép.',
          'Bộ chọn giả :nth-child(even) tô màu xen kẽ các dòng chẵn giúp người xem dễ dò hàng.',
          'Muốn gộp ô theo cột dùng thuộc tính colspan="n", gộp theo hàng dùng rowspan="n".',
        ],
        examples: [
          {
            label: 'Ví dụ: Bảng có ô gộp cột (colspan)',
            code: `<table>\n  <thead>\n    <tr><th colspan="3">DANH SÁCH ĐIỂM TIN HỌC</th></tr>\n    <tr><th>Mã HS</th><th>Họ tên</th><th>Điểm</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>HS01</td><td>Nguyễn Đức Anh</td><td>9.5</td></tr>\n    <tr><td>HS02</td><td>Trần Phương Linh</td><td>9.0</td></tr>\n  </tbody>\n</table>`,
            secondaryCode: `table { width: 100%; border-collapse: collapse; font-family: sans-serif; }\nth, td { border: 1px solid #94a3b8; padding: 8px; text-align: center; }\nth { background: #1e40af; color: #fff; }`,
            note: 'Thuộc tính colspan="3" kéo giãn ô tiêu đề phủ kín 3 cột bên dưới.',
          },
        ],
      },
      code: `<div class="container">
  <h2>THỜI KHÓA BIỂU HỌC TẬP</h2>
  <table>
    <thead>
      <tr>
        <th>Tiết</th>
        <th>Thứ 2</th>
        <th>Thứ 3</th>
        <th>Thứ 4</th>
        <th>Thứ 5</th>
        <th>Thứ 6</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>1</td>
        <td>Chào cờ</td>
        <td>Toán</td>
        <td>Tin học</td>
        <td>Vật lí</td>
        <td>Hóa học</td>
      </tr>
      <tr>
        <td>2</td>
        <td>Toán</td>
        <td>Toán</td>
        <td>Tin học</td>
        <td>Ngữ văn</td>
        <td>Sinh học</td>
      </tr>
      <tr>
        <td>3</td>
        <td>Ngữ văn</td>
        <td>Tiếng Anh</td>
        <td>Toán</td>
        <td>Lịch sử</td>
        <td>Tiếng Anh</td>
      </tr>
    </tbody>
  </table>
</div>`,
      secondaryCode: `body {
  font-family: Arial, sans-serif;
  background-color: #f1f5f9;
  padding: 20px;
}

.container {
  max-width: 600px;
  margin: 0 auto;
  background: white;
  padding: 20px;
  border-radius: 12px;
  box-shadow: 0 4px 6px rgba(0,0,0,0.05);
}

h2 {
  text-align: center;
  color: #1e3a8a;
}

table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 15px;
}

th, td {
  border: 1px solid #cbd5e1;
  padding: 10px;
  text-align: center;
  font-size: 13px;
}

th {
  background-color: #3b82f6;
  color: white;
}

tr:nth-child(even) {
  background-color: #f8fafc;
}`,
    },
  ],
  sql: [
    {
      title: '[DDL] Tạo CSDL & Bảng mới (HeidiSQL / KNTT 12)',
      description: 'Mẫu lệnh CREATE DATABASE, USE và CREATE TABLE theo SGK Tin học 12',
      theory: {
        concept:
          'Nhóm lệnh DDL (Data Definition Language - Ngôn ngữ định nghĩa dữ liệu) dùng để khởi tạo cấu trúc cơ sở dữ liệu và bảng biểu trước khi nhập dữ liệu. Mỗi bảng nên có một khóa chính (PRIMARY KEY) để định danh duy nhất từng bản ghi.',
        syntax: `CREATE DATABASE [IF NOT EXISTS] TenCSDL;\nUSE TenCSDL;\nCREATE TABLE TenBang (\n    TenCot KieuDuLieu PRIMARY KEY,\n    Cot2 KieuDuLieu NOT NULL DEFAULT GiaTri\n);`,
        keyPoints: [
          'Khóa chính (PRIMARY KEY) bắt buộc không trùng lặp và không được mang giá trị NULL.',
          'Các kiểu dữ liệu phổ biến trong SGK: INT (số nguyên), REAL/FLOAT (số thực), VARCHAR(n) (chuỗi ký tự), DATE (ngày tháng).',
          'Có thể thêm ràng buộc FOREIGN KEY (Cot) REFERENCES BangKhac(Cot) để liên kết dữ liệu giữa hai bảng.',
        ],
        examples: [
          {
            label: 'Ví dụ: Tạo bảng KHOA_HOC và thêm 2 dòng mẫu',
            code: `CREATE TABLE IF NOT EXISTS KHOA_HOC (\n    MaKH VARCHAR(10) PRIMARY KEY,\n    TenKH VARCHAR(60) NOT NULL,\n    HocPhi INT DEFAULT 0\n);\nINSERT INTO KHOA_HOC VALUES ('TIN12', 'Ôn thi Tin học 12', 0), ('SQL01', 'Thực hành SQL cơ bản', 100000);\nSELECT * FROM KHOA_HOC;`,
            note: 'Sau khi tạo bảng và thêm dữ liệu, bảng KHOA_HOC sẽ tự xuất hiện ở mục Các bảng bên dưới.',
          },
        ],
      },
      code: `# Bài thực hành tạo CSDL và Bảng (SGK Tin học 12 - Kết nối tri thức)
CREATE DATABASE IF NOT EXISTS QuanLyHocSinh;
USE QuanLyHocSinh;

-- Tạo bảng mới MON_HOC
CREATE TABLE IF NOT EXISTS MON_HOC (
    MaMH VARCHAR(10) PRIMARY KEY,
    TenMH VARCHAR(50) NOT NULL,
    SoTiet INT DEFAULT 35
);

-- Thêm các môn học mẫu
INSERT INTO MON_HOC (MaMH, TenMH, SoTiet) VALUES
('TIN12', 'Tin học 12 - KNTT', 70),
('TOAN12', 'Toán học 12', 105),
('VAN12', 'Ngữ văn 12', 105);

-- Hiển thị dữ liệu vừa tạo
SELECT * FROM MON_HOC;`,
    },
    {
      title: '[DDL] Khám phá CSDL & Bảng (SHOW TABLES & DESCRIBE)',
      description: 'Lệnh đặc trưng của HeidiSQL/MySQL để kiểm tra danh sách bảng và cấu trúc trường',
      theory: {
        concept:
          'Trước khi viết câu lệnh truy vấn dữ liệu, người làm việc với CSDL cần kiểm tra xem CSDL đang có những bảng nào, tên chính xác của từng cột, kiểu dữ liệu và cột nào đang đóng vai trò khóa chính (PRI) hay cho phép rỗng (NULL).',
        syntax: `SHOW DATABASES;\nSHOW TABLES;\nDESCRIBE TenBang;   -- hoặc viết tắt: DESC TenBang;`,
        keyPoints: [
          'SHOW TABLES liệt kê toàn bộ tên các bảng hiện có trong CSDL đang mở.',
          'DESCRIBE TenBang trả về các cột thông tin: Field (tên cột), Type (kiểu), Null (YES/NO), Key (PRI = khóa chính), Default.',
          'Có thể chạy cả hai lệnh cách nhau bằng dấu chấm phẩy (;) để xem nhiều bảng kết quả từ trên xuống dưới.',
        ],
        examples: [
          {
            label: 'Ví dụ: Xem cấu trúc cả 2 bảng LOP và HOC_SINH cùng lúc',
            code: `DESCRIBE LOP;\nDESCRIBE HOC_SINH;`,
            note: 'Hệ thống sẽ hiển thị 2 bảng cấu trúc lần lượt từ trên xuống dưới.',
          },
        ],
      },
      code: `# 1. Xem danh sách tất cả các bảng trong CSDL (HeidiSQL)
SHOW TABLES;

-- 2. Xem cấu trúc chi tiết các trường của bảng HOC_SINH
DESCRIBE HOC_SINH;`,
    },
    {
      title: '[DML] Thao tác dữ liệu: Thêm, Sửa, Xóa (INSERT, UPDATE, DELETE)',
      description: 'Chèn học sinh mới, sửa điểm và kiểm tra kết quả ngay lập tức',
      theory: {
        concept:
          'Nhóm lệnh DML (Data Manipulation Language - Ngôn ngữ thao tác dữ liệu) gồm INSERT (thêm bản ghi mới), UPDATE (cập nhật giá trị cột) và DELETE (xóa bản ghi). Khi chạy trên phần thực hành, các lệnh này tự động lưu thay đổi và chuyển vào mục "Lệnh đã chạy" để không bị chạy lặp lại.',
        syntax: `INSERT INTO TenBang (Cot1, Cot2) VALUES (GiaTri1, GiaTri2);\nUPDATE TenBang SET Cot1 = GiaTriMoi WHERE DieuKien;\nDELETE FROM TenBang WHERE DieuKien;`,
        keyPoints: [
          'LUÔN kiểm tra kỹ mệnh đề WHERE trước khi chạy UPDATE hoặc DELETE; nếu thiếu WHERE sẽ sửa/xóa toàn bộ các dòng trong bảng!',
          'Thứ tự và kiểu dữ liệu trong VALUES phải khớp với danh sách cột khai báo sau tên bảng.',
          'Nếu chèn bản ghi có khóa chính trùng với dòng đã tồn tại, hệ thống sẽ báo lỗi UNIQUE constraint failed.',
        ],
        examples: [
          {
            label: 'Ví dụ: Cập nhật phòng học cho lớp 12A1 và xem lại',
            code: `UPDATE LOP SET PhongHoc = 'P.301' WHERE MaLop = '12A1';\nSELECT * FROM LOP WHERE MaLop = '12A1';`,
            note: 'Lệnh UPDATE sẽ tự chuyển sang Lệnh đã chạy và dữ liệu bảng LOP bên dưới cập nhật ngay.',
          },
        ],
      },
      code: `# 1. Thêm một học sinh mới vào bảng HOC_SINH
INSERT INTO HOC_SINH (MaHS, HoTen, GioiTinh, NgaySinh, MaLop, DiemToan, DiemTin, DiemAnh)
VALUES ('HS07', 'Nguyễn Thị Minh Thư', 'Nữ', '2008-06-18', '12A1', 9.0, 9.8, 8.5);

-- 2. Cập nhật sửa điểm Tin học cho học sinh HS07
UPDATE HOC_SINH 
SET DiemTin = 10.0 
WHERE MaHS = 'HS07';

-- 3. Xem bản ghi vừa cập nhật
SELECT MaHS, HoTen, MaLop, DiemToan, DiemTin 
FROM HOC_SINH 
WHERE MaHS = 'HS07';`,
    },
    {
      title: '[DQL] Truy vấn điều kiện & Sắp xếp (SELECT, WHERE, ORDER BY)',
      description: 'Lọc danh sách học sinh có điểm Tin >= 8.5 và xếp hạng theo điểm',
      theory: {
        concept:
          'Câu lệnh SELECT ... FROM ... WHERE ... ORDER BY là truy vấn cốt lõi dùng để lấy các cột cần thiết, lọc theo điều kiện ở WHERE và sắp xếp kết quả bằng ORDER BY (ASC tăng dần, DESC giảm dần).',
        syntax: `SELECT Cot1, Cot2, BieuThuc AS BiDanh\nFROM TenBang\nWHERE DieuKienLoc\nORDER BY CotSapXep [ASC | DESC];`,
        keyPoints: [
          'Thứ tự thực thi chuẩn ANSI SQL: FROM → WHERE → SELECT → ORDER BY.',
          'Trong WHERE KHÔNG được dùng bí danh cột đặt ở SELECT (ví dụ: không viết WHERE Tong >= 17, mà phải viết WHERE DiemToan + DiemTin >= 17).',
          'Trong ORDER BY ĐƯỢC PHÉP dùng bí danh cột đã đặt ở SELECT (vì ORDER BY chạy sau SELECT).',
        ],
        examples: [
          {
            label: 'Ví dụ 1: Dùng biểu thức trong WHERE và bí danh ở ORDER BY (đúng chuẩn ANSI SQL)',
            code: `SELECT MaHS, HoTen, (DiemToan + DiemTin) AS TongDiem\nFROM HOC_SINH\nWHERE (DiemToan + DiemTin) >= 17\nORDER BY TongDiem DESC;`,
            note: 'Đúng chuẩn ANSI SQL: lọc bằng (DiemToan + DiemTin) tại WHERE, sắp xếp bằng TongDiem tại ORDER BY.',
          },
          {
            label: 'Ví dụ 2: Chạy nhiều câu lệnh SELECT cùng lúc',
            code: `SELECT * FROM LOP;\nSELECT MaHS, HoTen, DiemTin FROM HOC_SINH WHERE GioiTinh = 'Nữ';`,
            note: 'Cả 2 bảng kết quả sẽ hiển thị đầy đủ từ trên xuống dưới.',
          },
        ],
      },
      code: `-- Lọc học sinh có điểm môn Tin từ 8.5 trở lên, xếp giảm dần
SELECT MaHS, HoTen, MaLop, DiemToan, DiemTin 
FROM HOC_SINH 
WHERE DiemTin >= 8.5 
ORDER BY DiemTin DESC;`,
    },
    {
      title: '[DQL] Thống kê, Gom nhóm (COUNT, AVG, GROUP BY, HAVING)',
      description: 'Tính sĩ số, điểm trung bình môn Tin theo từng Lớp',
      theory: {
        concept:
          'GROUP BY gom các hàng có cùng giá trị thành từng nhóm để tính toán bằng các hàm gộp như COUNT (đếm), SUM (tổng), AVG (trung bình), MIN (nhỏ nhất), MAX (lớn nhất). Sau khi gom nhóm, HAVING dùng để lọc giữ lại những nhóm thỏa mãn điều kiện thống kê.',
        syntax: `SELECT CotNhom, COUNT(*) AS SoLuong, AVG(CotSo) AS TrungBinh\nFROM TenBang\nWHERE DieuKienHang\nGROUP BY CotNhom\nHAVING DieuKienNhom\nORDER BY TrungBinh DESC;`,
        keyPoints: [
          'Phân biệt WHERE và HAVING: WHERE lọc từng bản ghi TRƯỚC khi gom nhóm (không chứa hàm gộp); HAVING lọc trên từng nhóm SAU GROUP BY (thường chứa hàm gộp như COUNT, AVG, SUM).',
          'Theo chuẩn ANSI SQL (FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY), tại thời điểm GROUP BY và HAVING chạy thì bí danh ở SELECT chưa tồn tại — phải viết lại hàm gộp (ví dụ HAVING COUNT(MaHS) >= 2).',
          'Mọi cột không nằm trong hàm gộp ở SELECT đều nên xuất hiện trong GROUP BY.',
        ],
        examples: [
          {
            label: 'Ví dụ: Thống kê điểm trung bình Tin theo giới tính (nữ / nam)',
            code: `SELECT GioiTinh,\n       COUNT(*) AS SoHocSinh,\n       ROUND(AVG(DiemToan), 2) AS TB_Toan,\n       ROUND(AVG(DiemTin), 2) AS TB_Tin\nFROM HOC_SINH\nGROUP BY GioiTinh\nHAVING COUNT(*) >= 1\nORDER BY TB_Tin DESC;`,
            note: 'Chú ý dùng COUNT(*) trong HAVING thay vì bí danh SoHocSinh để đúng chuẩn ANSI SQL.',
          },
        ],
      },
      code: `-- Thống kê số lượng học sinh và điểm trung bình Tin của từng lớp
SELECT MaLop, 
       COUNT(MaHS) AS SiSo, 
       ROUND(AVG(DiemTin), 2) AS DiemTB_Tin, 
       MAX(DiemTin) AS DiemCaoNhat
FROM HOC_SINH
GROUP BY MaLop
HAVING COUNT(MaHS) >= 2
ORDER BY DiemTB_Tin DESC;`,
    },
    {
      title: '[DQL] Phép nối trong (INNER JOIN)',
      description: 'Chỉ lấy những học sinh đã được xếp vào lớp (khóa ngoại khớp cả 2 bảng)',
      theory: {
        concept:
          'INNER JOIN (phép kết nối trong) ghép các bản ghi từ hai bảng lại với nhau dựa trên điều kiện khớp khóa giữa khóa ngoại (HOC_SINH.MaLop) và khóa chính (LOP.MaLop). Chỉ những cặp bản ghi khớp ở CẢ HAI bảng mới xuất hiện trong kết quả.',
        syntax: `SELECT A.Cot1, B.Cot2\nFROM BangA AS A\nINNER JOIN BangB AS B ON A.KhoaNgoai = B.KhoaChinh;`,
        keyPoints: [
          'Những bản ghi không tìm được cặp khớp ở bảng kia (ví dụ học sinh HS07 có MaLop là NULL, hoặc lớp 12A4 chưa có học sinh) sẽ BỊ LOẠI BỎ trong INNER JOIN.',
          'Nên dùng tiền tố tên bảng hoặc bí danh bảng (hs.MaLop, l.MaLop) khi hai bảng có cột trùng tên để tránh lỗi ambiguous column name.',
          'Bí danh bảng đặt ở FROM/JOIN (như hs, l) ĐƯỢC PHÉP dùng ở mọi mệnh đề kể cả WHERE và HAVING.',
        ],
        examples: [
          {
            label: 'Ví dụ: Dùng bí danh bảng ngắn gọn khi INNER JOIN và lọc lớp',
            code: `SELECT hs.MaHS, hs.HoTen, l.TenLop, l.PhongHoc\nFROM HOC_SINH AS hs\nINNER JOIN LOP AS l ON hs.MaLop = l.MaLop\nWHERE hs.DiemTin >= 9.0\nORDER BY hs.DiemTin DESC;`,
            note: 'hs và l là bí danh BẢNG (tạo ở FROM) nên dùng hoàn toàn hợp chuẩn trong WHERE.',
          },
        ],
      },
      code: `-- INNER JOIN: Chỉ lấy học sinh đã được phân lớp
-- (Học sinh chưa có lớp hoặc Lớp chưa có học sinh sẽ không xuất hiện)
SELECT HOC_SINH.MaHS,
       HOC_SINH.HoTen, 
       LOP.TenLop, 
       LOP.GVCN, 
       HOC_SINH.DiemTin
FROM HOC_SINH
INNER JOIN LOP ON HOC_SINH.MaLop = LOP.MaLop
ORDER BY LOP.TenLop, HOC_SINH.HoTen;`,
    },
    {
      title: '[DQL] Phép nối ngoài bên trái (LEFT JOIN)',
      description: 'Giữ toàn bộ học sinh (kể cả học sinh chưa có lớp, cột lớp sẽ là NULL)',
      theory: {
        concept:
          'LEFT JOIN giữ lại TOÀN BỘ các bản ghi của bảng đứng bên TRÁI mệnh đề JOIN, bất kể có tìm thấy bản ghi khớp bên bảng phải hay không. Nếu không có dòng khớp bên phải, các cột lấy từ bảng phải sẽ mang giá trị NULL.',
        syntax: `SELECT A.Cot1, B.Cot2\nFROM BangTrai AS A\nLEFT JOIN BangPhai AS B ON A.Khoa = B.Khoa;`,
        keyPoints: [
          'Rất hữu ích khi cần thống kê không bỏ sót đối tượng ở bảng chính (ví dụ: liệt kê toàn bộ học sinh dù em đó chưa được xếp lớp).',
          'Muốn tìm riêng các bản ghi chưa ghép được (ví dụ học sinh chưa có lớp), thêm điều kiện WHERE B.KhoaChinh IS NULL.',
          'Lưu ý dùng IS NULL / IS NOT NULL chứ không dùng dấu = NULL.',
        ],
        examples: [
          {
            label: 'Ví dụ: Tìm những học sinh chưa có thông tin lớp khớp trong bảng LOP',
            code: `SELECT hs.MaHS, hs.HoTen, hs.MaLop, l.TenLop\nFROM HOC_SINH AS hs\nLEFT JOIN LOP AS l ON hs.MaLop = l.MaLop\nWHERE l.MaLop IS NULL;`,
            note: 'Kết hợp LEFT JOIN với IS NULL để tìm bản ghi "mồ côi" (chưa phân lớp: HS07).',
          },
        ],
      },
      code: `-- LEFT JOIN: Giữ lại toàn bộ học sinh ở bảng bên trái (HOC_SINH)
-- Học sinh HS07 chưa được phân lớp (MaLop NULL), các cột TenLop, GVCN sẽ hiển thị NULL
SELECT HOC_SINH.MaHS,
       HOC_SINH.HoTen,
       HOC_SINH.MaLop,
       LOP.TenLop,
       LOP.GVCN
FROM HOC_SINH
LEFT JOIN LOP ON HOC_SINH.MaLop = LOP.MaLop
ORDER BY HOC_SINH.MaHS;`,
    },
    {
      title: '[DQL] Phép nối ngoài bên phải (RIGHT JOIN)',
      description: 'Giữ toàn bộ danh sách lớp (kể cả lớp 12A4 chưa có học sinh, cột học sinh sẽ là NULL)',
      theory: {
        concept:
          'RIGHT JOIN hoạt động ngược lại với LEFT JOIN: giữ lại TOÀN BỘ bản ghi của bảng đứng bên PHẢI mệnh đề JOIN. Nếu một bản ghi bên phải chưa có dòng khớp tương ứng ở bảng trái, các cột của bảng trái sẽ có giá trị NULL.',
        syntax: `SELECT A.Cot1, B.Cot2\nFROM BangTrai AS A\nRIGHT JOIN BangPhai AS B ON A.Khoa = B.Khoa;`,
        keyPoints: [
          'Trong bài mẫu, lớp 12A4 nằm ở bảng LOP (bên phải) nhưng chưa có học sinh nào ở HOC_SINH (bên trái), nên dòng 12A4 vẫn xuất hiện với MaHS = NULL, HoTen = NULL.',
          'Mọi câu lệnh A RIGHT JOIN B đều có thể viết tương đương thành B LEFT JOIN A bằng cách đổi vị trí hai bảng.',
        ],
        examples: [
          {
            label: 'Ví dụ: Đếm sĩ số tất cả các lớp (kể cả lớp có 0 học sinh)',
            code: `SELECT l.MaLop, l.TenLop, COUNT(hs.MaHS) AS SiSo\nFROM HOC_SINH AS hs\nRIGHT JOIN LOP AS l ON hs.MaLop = l.MaLop\nGROUP BY l.MaLop, l.TenLop\nORDER BY l.MaLop;`,
            note: 'Dùng COUNT(hs.MaHS) thay vì COUNT(*) để lớp 12A4 trả về đúng sĩ số 0 (vì COUNT bỏ qua giá trị NULL).',
          },
        ],
      },
      code: `-- RIGHT JOIN: Giữ lại toàn bộ danh sách lớp ở bảng bên phải (LOP)
-- Lớp 12A4 hiện chưa có học sinh nào, các cột MaHS, HoTen sẽ hiển thị NULL
SELECT LOP.MaLop,
       LOP.TenLop,
       LOP.GVCN,
       HOC_SINH.MaHS,
       HOC_SINH.HoTen
FROM HOC_SINH
RIGHT JOIN LOP ON HOC_SINH.MaLop = LOP.MaLop
ORDER BY LOP.MaLop;`,
    },
    {
      title: '[TCL] Quản lý Giao dịch & Hoàn tác an toàn (TRANSACTION, ROLLBACK)',
      description: 'Minh họa an toàn dữ liệu khi có sự cố thao tác nhầm',
      theory: {
        concept:
          'Giao dịch (Transaction) gom một chuỗi các thao tác thay đổi dữ liệu thành một khối thống nhất theo nguyên tắc "tất cả hoặc không có gì" (Atomicity). Nếu phát hiện sai sót giữa chừng, lệnh ROLLBACK sẽ hoàn tác toàn bộ thay đổi về trạng thái ban đầu; nếu đúng hết thì dùng COMMIT để xác nhận lưu vĩnh viễn.',
        syntax: `BEGIN TRANSACTION;\n  -- Các lệnh INSERT / UPDATE / DELETE...\nCOMMIT;    -- Lưu vĩnh viễn\n-- hoặc:\nROLLBACK;  -- Hủy bỏ và khôi phục trạng thái trước BEGIN`,
        keyPoints: [
          'TCL (Transaction Control Language) giúp bảo vệ tính toàn vẹn dữ liệu khi thực hiện các nghiệp vụ quan trọng (chuyển khoản, trừ tồn kho, cập nhật hàng loạt).',
          'Trước khi COMMIT, mọi thay đổi chỉ nằm tạm trong phiên giao dịch và có thể khôi phục nguyên vẹn bằng ROLLBACK.',
        ],
        examples: [
          {
            label: 'Ví dụ: Sửa thử điểm hàng loạt rồi hoàn tác bằng ROLLBACK',
            code: `BEGIN TRANSACTION;\nUPDATE HOC_SINH SET DiemTin = 10;\nSELECT MaHS, HoTen, DiemTin FROM HOC_SINH;\nROLLBACK;\nSELECT MaHS, HoTen, DiemTin FROM HOC_SINH;`,
            note: 'Bảng #1 hiển thị điểm đang sửa tạm là 10; sau ROLLBACK, Bảng #2 trở về điểm gốc ban đầu.',
          },
        ],
      },
      code: `-- Bắt đầu khối giao dịch
BEGIN TRANSACTION;

-- Thao tác xóa thử học sinh HS01
DELETE FROM HOC_SINH WHERE MaHS = 'HS01';

-- Nhận ra thao tác xóa nhầm, lập tức hoàn tác lại (ROLLBACK)!
ROLLBACK;

-- Kiểm tra lại: Bản ghi HS01 vẫn còn nguyên vẹn trong CSDL
SELECT MaHS, HoTen, MaLop FROM HOC_SINH WHERE MaHS = 'HS01';`,
    },
  ],
  python: [
    {
      title: 'Tính tổng các số chẵn trong mảng',
      description: 'Duyệt danh sách và tính tổng phần tử thỏa điều kiện chia hết cho 2',
      theory: {
        concept:
          'Để xử lý từng phần tử trong danh sách (list) ở Python, ta dùng vòng lặp for x in a kết hợp câu lệnh điều kiện if x % 2 == 0 kiểm tra số chẵn (phép chia lấy dư % cho 2 bằng 0). Ngoài ra Python hỗ trợ List Comprehension giúp viết ngắn gọn trên một dòng.',
        syntax: `tong = 0\nfor x in danh_sach:\n    if x % 2 == 0:\n        tong += x\n# Hoặc dùng List Comprehension:\ntong = sum([x for x in danh_sach if x % 2 == 0])`,
        keyPoints: [
          'Toán tử % (modulo) trả về phần dư của phép chia nguyên; x % 2 == 0 là số chẵn, x % 2 != 0 là số lẻ.',
          'Độ phức tạp thời gian của thuật toán duyệt một vòng lặp là O(n) với n là số phần tử của danh sách.',
          'Hàm tích hợp sum(...) và len(...) giúp tính tổng và đếm số lượng nhanh gọn, ít lỗi.',
        ],
        examples: [
          {
            label: 'Ví dụ: Đếm và tính trung bình cộng các số lẻ lớn hơn 5',
            code: `a = [12, 7, 18, 5, 24, 9, 30, 15]\nso_le = [x for x in a if x % 2 != 0 and x > 5]\nprint("Các số lẻ > 5:", so_le)\nprint("Số lượng:", len(so_le))\nprint("Trung bình:", sum(so_le) / len(so_le))`,
            note: 'Kết hợp điều kiện logic and để lọc đồng thời hai tiêu chí trong List Comprehension.',
          },
        ],
      },
      code: `# Cho danh sách điểm số / phần tử
a = [12, 7, 18, 5, 24, 9, 30]

# Cách 1: Dùng vòng lặp for
tong_chan = 0
for x in a:
    if x % 2 == 0:
        tong_chan += x

print("Danh sách:", a)
print("Tổng các số chẵn là:", tong_chan)

# Cách 2: List comprehension ngắn gọn
res = [x for x in a if x % 2 == 0]
print("Các số chẵn:", res)
print("Tổng =", sum(res))`,
    },
    {
      title: 'Kiểm tra Số nguyên tố',
      description: 'Định nghĩa hàm kiểm tra số nguyên tố và liệt kê từ 1 đến N',
      theory: {
        concept:
          'Số nguyên tố là số nguyên dương lớn hơn 1 và chỉ có đúng 2 ước là 1 và chính nó. Để tối ưu kiểm tra một số n, ta chỉ cần thử chia từ 2 đến phần nguyên của √n — vì nếu n có ước lớn hơn √n thì chắc chắn phải có ước tương ứng nhỏ hơn hoặc bằng √n.',
        syntax: `def is_prime(n):\n    if n < 2: return False\n    for i in range(2, int(n**0.5) + 1):\n        if n % i == 0: return False\n    return True`,
        keyPoints: [
          'Số 0 và 1 KHÔNG phải là số nguyên tố; số 2 là số nguyên tố chẵn duy nhất.',
          'Duyệt đến √n giảm độ phức tạp từ O(n) xuống O(√n), chạy rất nhanh với số lớn.',
          'Khi cần tìm nhiều số nguyên tố liên tiếp (như 1..10^6), nên dùng thuật toán Sàng Eratosthenes.',
        ],
        examples: [
          {
            label: 'Ví dụ: Đếm số nguyên tố trong đoạn [10, 100]',
            code: `def is_prime(n):\n    if n < 2: return False\n    for i in range(2, int(n**0.5) + 1):\n        if n % i == 0: return False\n    return True\n\nds = [x for x in range(10, 101) if is_prime(x)]\nprint("Số nguyên tố [10..100]:", ds)\nprint("Tổng cộng:", len(ds))`,
            note: 'Hàm range(10, 101) duyệt các số nguyên từ 10 đến 100 (cận trên không lấy 101).',
          },
        ],
      },
      code: `def is_prime(n):
    if n < 2:
        return False
    for i in range(2, int(n**0.5) + 1):
        if n % i == 0:
            return False
    return True

n = 50
primes = [x for x in range(2, n + 1) if is_prime(x)]
print(f"Các số nguyên tố từ 2 đến {n}:")
print(primes)
print(f"Tổng cộng có {len(primes)} số nguyên tố.")`,
    },
    {
      title: 'Thuật toán Sắp xếp nổi bọt (Bubble Sort)',
      description: 'Sắp xếp danh sách tăng dần từng bước',
      theory: {
        concept:
          'Bubble Sort hoạt động bằng cách duyệt nhiều lượt qua danh sách, ở mỗi lượt liên tục so sánh hai phần tử đứng kề nhau (a[j] và a[j+1]) và hoán đổi nếu sai thứ tự. Sau mỗi lượt thứ i, phần tử lớn nhất còn lại sẽ "nổi" về đúng vị trí cuối dãy.',
        syntax: `for i in range(n):\n    for j in range(0, n - i - 1):\n        if a[j] > a[j + 1]:\n            a[j], a[j + 1] = a[j + 1], a[j]`,
        keyPoints: [
          'Trong Python, cú pháp a[x], a[y] = a[y], a[x] hoán đổi hai giá trị trực tiếp mà không cần biến tạm.',
          'Độ phức tạp thời gian trung bình và xấu nhất là O(n²); tốt nhất là O(n) nếu thêm cờ kiểm tra mảng đã sắp xếp.',
          'Nếu muốn sắp xếp giảm dần, chỉ cần đảo dấu so sánh thành a[j] < a[j + 1].',
        ],
        examples: [
          {
            label: 'Ví dụ: Sắp xếp nổi bọt GIẢM DẦN với tối ưu dừng sớm',
            code: `a = [5, 1, 9, 3, 7, 2]\nn = len(a)\nfor i in range(n):\n    swapped = False\n    for j in range(0, n - i - 1):\n        if a[j] < a[j + 1]:\n            a[j], a[j + 1] = a[j + 1], a[j]\n            swapped = True\n    if not swapped:\n        break\nprint("Sắp xếp giảm dần:", a)`,
            note: 'Biến cờ swapped giúp dừng vòng lặp ngay khi dãy đã có thứ tự.',
          },
        ],
      },
      code: `def bubble_sort(arr):
    n = len(arr)
    a = arr.copy()
    for i in range(n):
        for j in range(0, n - i - 1):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
    return a

arr = [64, 34, 25, 12, 22, 11, 90]
print("Mảng ban đầu:", arr)
sorted_arr = bubble_sort(arr)
print("Mảng sau khi sắp xếp:", sorted_arr)`,
    },
  ],
  cpp: [
    {
      title: 'Tính tổng số chẵn trong mảng (C++)',
      description: 'Nhập vector và duyệt tính tổng các số chẵn',
      theory: {
        concept:
          'Trong C++, std::vector<int> là mảng động linh hoạt hơn mảng tĩnh, đi kèm vòng lặp range-based for (int x : a) giúp duyệt qua mọi phần tử an toàn, tránh lỗi vượt quá chỉ số mảng.',
        syntax: `vector<int> a = {1, 2, 3, 4};\nfor (int x : a) {\n    if (x % 2 == 0) tong += x;\n}`,
        keyPoints: [
          'Cần khai báo #include <vector> khi dùng vector và #include <iostream> cho cin/cout.',
          'Khi tổng có thể vượt quá 2 × 10⁹, cần dùng kiểu long long thay cho int để tránh tràn số (integer overflow).',
        ],
        examples: [
          {
            label: 'Ví dụ: Tìm giá trị lớn nhất và đếm số phần tử dương trong vector',
            code: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> a = {-3, 12, 7, -5, 24, 9};\n    int maxVal = a[0], cntPos = 0;\n    for (int x : a) {\n        if (x > maxVal) maxVal = x;\n        if (x > 0) cntPos++;\n    }\n    cout << "Max = " << maxVal << ", So duong = " << cntPos << endl;\n    return 0;\n}`,
            note: 'Khởi tạo maxVal = a[0] (thay vì 0) để đúng ngay cả khi toàn bộ mảng là số âm.',
          },
        ],
      },
      code: `#include <iostream>
#include <vector>

using namespace std;

int main() {
    vector<int> a = {12, 7, 18, 5, 24, 9, 30};
    int tong_chan = 0;

    cout << "Cac so chan trong mang: ";
    for (int x : a) {
        if (x % 2 == 0) {
            cout << x << " ";
            tong_chan += x;
        }
    }
    cout << endl;
    cout << "Tong cac so chan = " << tong_chan << endl;

    return 0;
}`,
    },
    {
      title: 'Đệ quy tính số Fibonacci',
      description: 'Hàm đệ quy in ra dãy Fibonacci',
      theory: {
        concept:
          'Dãy Fibonacci bắt đầu bằng F(0) = 0, F(1) = 1 và từ phần tử thứ 2 trở đi: F(n) = F(n - 1) + F(n - 2). Dù định nghĩa toán học mang tính đệ quy, trong lập trình nên dùng vòng lặp (hoặc quy hoạch động) để đạt độ phức tạp O(n) thay vì đệ quy thuần O(2^n).',
        syntax: `F(0) = 0, F(1) = 1\nF(n) = F(n - 1) + F(n - 2)  (với n >= 2)`,
        keyPoints: [
          'Số Fibonacci tăng theo cấp số mũ nên cần dùng kiểu long long (tính an toàn tới F(92) trước khi vượt 64-bit).',
          'Đệ quy thuần tính lặp lại các bài toán con rất nhiều lần; vòng lặp từ 2 đến n chỉ mất O(n) thời gian và O(1) bộ nhớ.',
        ],
        examples: [
          {
            label: 'Ví dụ: Tính F(n) và tổng n số Fibonacci đầu tiên',
            code: `#include <iostream>\nusing namespace std;\n\nint main() {\n    int n = 10;\n    long long a = 0, b = 1, sum = 0;\n    for (int i = 0; i < n; i++) {\n        cout << a << " ";\n        sum += a;\n        long long next = a + b;\n        a = b;\n        b = next;\n    }\n    cout << "\\nTong = " << sum << endl;\n    return 0;\n}`,
            note: 'Dùng hai biến cuộn a, b giúp tính liên tiếp chỉ trong một vòng lặp.',
          },
        ],
      },
      code: `#include <iostream>

using namespace std;

long long fibonacci(int n) {
    if (n <= 1) return n;
    long long a = 0, b = 1, c = 0;
    for (int i = 2; i <= n; i++) {
        c = a + b;
        a = b;
        b = c;
    }
    return b;
}

int main() {
    int n = 15;
    cout << "Day " << n << " so Fibonacci dau tien: " << endl;
    for (int i = 0; i < n; i++) {
        cout << fibonacci(i) << " ";
    }
    cout << endl;
    return 0;
}`,
    },
    {
      title: 'Thuật toán Tìm kiếm nhị phân (Binary Search)',
      description: 'Tìm kiếm phần tử trong mảng đã sắp xếp với O(log N)',
      theory: {
        concept:
          'Tìm kiếm nhị phân (chia để trị) thu hẹp một nửa khoảng tìm kiếm [left, right] sau mỗi bước bằng cách so sánh phần tử ở giữa mid với target: nếu nhỏ hơn thì tìm bên phải (left = mid + 1), nếu lớn hơn thì tìm bên trái (right = mid - 1).',
        syntax: `int mid = left + (right - left) / 2;\nif (arr[mid] == target) return mid;\nif (arr[mid] < target) left = mid + 1; else right = mid - 1;`,
        keyPoints: [
          'Điều kiện BẮT BUỘC: mảng đầu vào phải được SẮP XẾP trước (tăng dần hoặc giảm dần).',
          'Viết mid = left + (right - left) / 2 an toàn hơn (left + right) / 2 vì tránh tràn số nguyên khi chỉ số lớn.',
          'Độ phức tạp thời gian là O(log₂ N) — ví dụ mảng 1 triệu phần tử chỉ cần tối đa ~20 lần so sánh.',
        ],
        examples: [
          {
            label: 'Ví dụ: Tìm vị trí đầu tiên >= target (Lower Bound)',
            code: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> a = {2, 5, 8, 12, 16, 23, 38, 56};\n    int target = 15, l = 0, r = (int)a.size() - 1, ans = -1;\n    while (l <= r) {\n        int mid = l + (r - l) / 2;\n        if (a[mid] >= target) { ans = mid; r = mid - 1; }\n        else l = mid + 1;\n    }\n    cout << "Vi tri dau tien >= " << target << " la index " << ans << " (gia tri " << a[ans] << ")" << endl;\n    return 0;\n}`,
            note: 'Biến thể tìm kiếm nhị phân rất hay gặp trong đề thi HSG Tin học.',
          },
        ],
      },
      code: `#include <iostream>
#include <vector>

using namespace std;

int binarySearch(const vector<int>& arr, int target) {
    int left = 0, right = arr.size() - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    return -1;
}

int main() {
    vector<int> a = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    int target = 23;

    int idx = binarySearch(a, target);
    if (idx != -1) {
        cout << "Tim thay phan tu " << target << " tai vi tri index: " << idx << endl;
    } else {
        cout << "Khong tim thay " << target << " trong mang." << endl;
    }

    return 0;
}`,
    },
  ],
};

// SQL.js in-memory database instance & metadata
let sqlDbInstance: any = null;
let currentDbName: string = 'QuanLyHocSinh';
let currentPresetKey: string = 'hoc_sinh';

export function getActiveDbName(): string {
  return currentDbName;
}

export async function initSqlEngine(presetKey: string = 'hoc_sinh'): Promise<any> {
  // Load sql-wasm.js from CDN if not already loaded
  if (!(window as any).initSqlJs) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Không thể tải thư viện SQL WebAssembly từ CDN'));
      document.body.appendChild(script);
    });
  }

  const initSqlJs = (window as any).initSqlJs;
  const SQL = await initSqlJs({
    locateFile: (file: string) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`,
  });

  sqlDbInstance = new SQL.Database();
  currentPresetKey = presetKey;
  if (presetKey === 'empty') {
    currentDbName = 'CSDL_Moi';
  } else if (presetKey === 'thu_vien') {
    currentDbName = 'ThuVienTruongHoc';
  } else {
    currentDbName = 'QuanLyHocSinh';
  }

  // Populate preset tables
  const preset = SQL_PRESETS[presetKey];
  if (preset && preset.sql && preset.sql.trim()) {
    sqlDbInstance.run(preset.sql);
  }

  return sqlDbInstance;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1] || '';

    if (inLineComment) {
      current += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }
    if (inSingle) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      current += ch;
      if (ch === '"' && next === '"') {
        current += next;
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inBacktick) {
      current += ch;
      if (ch === '`') inBacktick = false;
      continue;
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      current += ch;
      continue;
    }
    if (ch === '#') {
      inLineComment = true;
      current += ch;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      current += ch;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      current += ch;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      current += ch;
      continue;
    }
    if (ch === '`') {
      inBacktick = true;
      current += ch;
      continue;
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

interface TopLevelToken {
  type: 'WORD' | 'IDENT' | 'STR' | 'NUM' | 'OP' | 'PAREN';
  raw: string;
  inner?: string;
  start: number;
  end: number;
}

function unquoteSqlIdent(raw: string): string {
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith('`') && raw.endsWith('`')) ||
    (raw.startsWith("'") && raw.endsWith("'")) ||
    (raw.startsWith('[') && raw.endsWith(']'))
  ) {
    return raw.slice(1, -1).replace(/""/g, '"').replace(/''/g, "'");
  }
  return raw;
}

function tokenizeTopLevelSql(sql: string): TopLevelToken[] {
  const tokens: TopLevelToken[] = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1] || '';

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Comments
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < n && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '#') {
      i++;
      while (i < n && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Single-quoted string literal
    if (ch === "'") {
      const start = i++;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          break;
        } else {
          i++;
        }
      }
      tokens.push({ type: 'STR', raw: sql.slice(start, i), start, end: i });
      continue;
    }

    // Quoted identifiers: "...", `...`, [...]
    if (ch === '"' || ch === '`' || ch === '[') {
      const start = i;
      const closeCh = ch === '[' ? ']' : ch;
      i++;
      while (i < n) {
        if (sql[i] === closeCh && closeCh !== ']' && sql[i + 1] === closeCh) {
          i += 2;
        } else if (sql[i] === closeCh) {
          i++;
          break;
        } else {
          i++;
        }
      }
      tokens.push({ type: 'IDENT', raw: sql.slice(start, i), start, end: i });
      continue;
    }

    // Balanced parentheses block (...)
    if (ch === '(') {
      const start = i++;
      let depth = 1;
      while (i < n && depth > 0) {
        const c = sql[i];
        const nx = sql[i + 1] || '';
        if (c === '-' && nx === '-') {
          i += 2;
          while (i < n && sql[i] !== '\n') i++;
        } else if (c === '#') {
          i++;
          while (i < n && sql[i] !== '\n') i++;
        } else if (c === '/' && nx === '*') {
          i += 2;
          while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
          i += 2;
        } else if (c === "'") {
          i++;
          while (i < n) {
            if (sql[i] === "'" && sql[i + 1] === "'") i += 2;
            else if (sql[i] === "'") { i++; break; }
            else i++;
          }
        } else if (c === '"' || c === '`') {
          const q = c;
          i++;
          while (i < n) {
            if (sql[i] === q && sql[i + 1] === q) i += 2;
            else if (sql[i] === q) { i++; break; }
            else i++;
          }
        } else if (c === '(') {
          depth++;
          i++;
        } else if (c === ')') {
          depth--;
          i++;
        } else {
          i++;
        }
      }
      tokens.push({
        type: 'PAREN',
        raw: sql.slice(start, i),
        inner: sql.slice(start + 1, Math.max(start + 1, i - 1)),
        start,
        end: i,
      });
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < n && /[0-9.]/.test(sql[i])) i++;
      tokens.push({ type: 'NUM', raw: sql.slice(start, i), start, end: i });
      continue;
    }

    // Identifiers / SQL Keywords (supports Vietnamese Unicode letters)
    if (/[A-Za-z_\u00C0-\u1EF9$]/.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_\u00C0-\u1EF9$]/.test(sql[i])) i++;
      tokens.push({ type: 'WORD', raw: sql.slice(start, i), start, end: i });
      continue;
    }

    // Operators / Punctuation
    tokens.push({ type: 'OP', raw: ch, start: i, end: i + 1 });
    i++;
  }

  return tokens;
}

const NON_ALIAS_PRECEDING_WORDS = new Set([
  'AS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'AND', 'OR', 'NOT', 'IS', 'IN',
  'LIKE', 'GLOB', 'MATCH', 'REGEXP', 'BETWEEN', 'EXISTS', 'DISTINCT', 'ALL',
  'OVER', 'FROM', 'CAST', 'COLLATE', 'FILTER', 'WITHIN',
]);

const RESERVED_CLAUSE_KEYWORDS = new Set([
  'AND', 'OR', 'NOT', 'NULL', 'TRUE', 'FALSE', 'IS', 'IN', 'LIKE', 'GLOB',
  'MATCH', 'REGEXP', 'BETWEEN', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE',
  'END', 'ASC', 'DESC', 'CAST', 'AS', 'NULLS', 'FIRST', 'LAST', 'ESCAPE',
  'COLLATE', 'CURRENT_DATE', 'CURRENT_TIME', 'CURRENT_TIMESTAMP',
]);

function extractSelectAliasEntries(
  selectTokens: TopLevelToken[],
  rawSql: string
): Map<string, { alias: string; expr: string }> {
  const aliases = new Map<string, { alias: string; expr: string }>();
  // Split selectTokens by top-level comma
  const groups: TopLevelToken[][] = [];
  let cur: TopLevelToken[] = [];
  for (const t of selectTokens) {
    if (t.type === 'OP' && t.raw === ',') {
      if (cur.length > 0) groups.push(cur);
      cur = [];
    } else {
      cur.push(t);
    }
  }
  if (cur.length > 0) groups.push(cur);

  for (const grp of groups) {
    if (grp.length === 0) continue;
    const first = grp[0];
    if (first.type === 'OP' && first.raw === '*') continue;
    if (grp.length >= 3 && grp[grp.length - 1].type === 'OP' && grp[grp.length - 1].raw === '*') continue;

    const last = grp[grp.length - 1];
    const prev = grp.length >= 2 ? grp[grp.length - 2] : null;
    const isLastValidAliasTok =
      last.type === 'IDENT' ||
      (last.type === 'WORD' && !RESERVED_CLAUSE_KEYWORDS.has(last.raw.toUpperCase()));

    if (
      grp.length >= 3 &&
      prev &&
      prev.type === 'WORD' &&
      prev.raw.toUpperCase() === 'AS' &&
      (isLastValidAliasTok || last.type === 'STR')
    ) {
      const alias = unquoteSqlIdent(last.raw);
      const expr = rawSql.slice(grp[0].start, prev.start).trim();
      if (alias) aliases.set(alias.toLowerCase(), { alias, expr });
      continue;
    }

    if (grp.length >= 2 && prev && isLastValidAliasTok) {
      const prevUpper = prev.type === 'WORD' ? prev.raw.toUpperCase() : '';
      const canPrecedeImplicitAlias =
        prev.type === 'PAREN' ||
        prev.type === 'STR' ||
        prev.type === 'IDENT' ||
        prev.type === 'NUM' ||
        (prev.type === 'WORD' && !NON_ALIAS_PRECEDING_WORDS.has(prevUpper));
      if (canPrecedeImplicitAlias) {
        const alias = unquoteSqlIdent(last.raw);
        const expr = rawSql.slice(grp[0].start, last.start).trim();
        if (alias) aliases.set(alias.toLowerCase(), { alias, expr });
      }
    }
  }

  return aliases;
}

function collectFromColumns(
  fromTokens: TopLevelToken[],
  getTableColumns: (tableName: string) => string[],
  cteColumnsMap: Map<string, Set<string> | null>
): { cols: Set<string>; unknownSource: boolean } {
  const cols = new Set<string>();
  let unknownSource = false;

  const expectTableAfter = new Set(['FROM', 'JOIN', 'STRAIGHT_JOIN']);
  let expectingTable = true; // fromTokens starts right after FROM keyword

  for (let i = 0; i < fromTokens.length; i++) {
    const t = fromTokens[i];
    if (t.type === 'OP' && t.raw === ',') {
      expectingTable = true;
      continue;
    }
    if (t.type === 'WORD') {
      const up = t.raw.toUpperCase();
      if (up === 'ON' || up === 'USING') {
        expectingTable = false;
        continue;
      }
      if (expectTableAfter.has(up)) {
        expectingTable = true;
        continue;
      }
      if (['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'NATURAL', 'OUTER'].includes(up)) {
        continue;
      }
    }

    if (expectingTable) {
      expectingTable = false;
      if (t.type === 'PAREN' && t.inner) {
        // Derived subquery in FROM: expose inner aliases & columns
        const innerToks = tokenizeTopLevelSql(t.inner);
        const innerInfo = extractExposedColumnsFromQueryTokens(innerToks, t.inner, getTableColumns, cteColumnsMap);
        if (innerInfo.unknownSource) {
          unknownSource = true;
        }
        innerInfo.cols.forEach((c) => cols.add(c));
      } else if (t.type === 'WORD' || t.type === 'IDENT') {
        let tblName = unquoteSqlIdent(t.raw);
        // Handle schema.table syntax
        if (
          i + 2 < fromTokens.length &&
          fromTokens[i + 1].type === 'OP' &&
          fromTokens[i + 1].raw === '.' &&
          (fromTokens[i + 2].type === 'WORD' || fromTokens[i + 2].type === 'IDENT')
        ) {
          tblName = unquoteSqlIdent(fromTokens[i + 2].raw);
          i += 2;
        }
        const cteEntry = cteColumnsMap.get(tblName.toLowerCase());
        if (cteEntry !== undefined) {
          if (cteEntry === null) {
            unknownSource = true;
          } else {
            cteEntry.forEach((c) => cols.add(c));
          }
        } else {
          const tableCols = getTableColumns(tblName);
          if (tableCols.length === 0) {
            unknownSource = true;
          } else {
            tableCols.forEach((c) => cols.add(c.toLowerCase()));
          }
        }
      }
    }
  }

  return { cols, unknownSource };
}

function extractExposedColumnsFromQueryTokens(
  tokens: TopLevelToken[],
  rawSql: string,
  getTableColumns: (tableName: string) => string[],
  cteColumnsMap: Map<string, Set<string> | null>
): { cols: Set<string>; unknownSource: boolean } {
  const cols = new Set<string>();
  let unknownSource = false;

  // Locate SELECT ... FROM
  let selIdx = -1;
  let fromIdx = -1;
  let endFromIdx = tokens.length;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'WORD') continue;
    const up = t.raw.toUpperCase();
    if (selIdx === -1 && up === 'SELECT') {
      selIdx = i + 1;
      if (
        selIdx < tokens.length &&
        tokens[selIdx].type === 'WORD' &&
        (tokens[selIdx].raw.toUpperCase() === 'DISTINCT' || tokens[selIdx].raw.toUpperCase() === 'ALL')
      ) {
        selIdx++;
      }
    } else if (selIdx !== -1 && fromIdx === -1 && up === 'FROM') {
      fromIdx = i;
    } else if (
      fromIdx !== -1 &&
      ['WHERE', 'GROUP', 'HAVING', 'ORDER', 'LIMIT', 'UNION', 'INTERSECT', 'EXCEPT'].includes(up)
    ) {
      endFromIdx = i;
      break;
    }
  }

  if (selIdx === -1) return { cols, unknownSource: true };
  const projEnd = fromIdx === -1 ? tokens.length : fromIdx;
  const projToks = tokens.slice(selIdx, projEnd);

  // Add aliases + bare column names in SELECT projection
  const aliasMap = extractSelectAliasEntries(projToks, rawSql);
  aliasMap.forEach((_v, k) => cols.add(k));

  let hasStar = false;
  for (let i = 0; i < projToks.length; i++) {
    const t = projToks[i];
    if (t.type === 'OP' && t.raw === '*') hasStar = true;
    if ((t.type === 'WORD' || t.type === 'IDENT') && (i === 0 || (projToks[i - 1].type === 'OP' && (projToks[i - 1].raw === ',' || projToks[i - 1].raw === '.')))) {
      cols.add(unquoteSqlIdent(t.raw).toLowerCase());
    }
  }

  if (fromIdx !== -1) {
    const fromInfo = collectFromColumns(tokens.slice(fromIdx + 1, endFromIdx), getTableColumns, cteColumnsMap);
    if (hasStar) {
      fromInfo.cols.forEach((c) => cols.add(c));
      if (fromInfo.unknownSource) unknownSource = true;
    }
  }

  return { cols, unknownSource };
}

/**
 * Kiểm tra một câu lệnh SQL theo chuẩn ANSI SQL:
 * Theo thứ tự thực thi (FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY),
 * bí danh cột được đặt ở SELECT không được phép sử dụng trong WHERE, GROUP BY hoặc HAVING.
 */
export function validateAnsiSqlSelectAliases(
  sql: string,
  getTableColumns: (tableName: string) => string[]
): string | null {
  const tokens = tokenizeTopLevelSql(sql);
  if (tokens.length === 0) return null;

  const cteColumnsMap = new Map<string, Set<string> | null>();

  const validateNestedParens = (toks: TopLevelToken[]): string | null => {
    for (const t of toks) {
      if (t.type === 'PAREN' && t.inner) {
        const innerToks = tokenizeTopLevelSql(t.inner);
        if (
          innerToks.length > 0 &&
          innerToks[0].type === 'WORD' &&
          (innerToks[0].raw.toUpperCase() === 'SELECT' || innerToks[0].raw.toUpperCase() === 'WITH')
        ) {
          const nestedErr = validateQueryTokens(innerToks, t.inner, cteColumnsMap);
          if (nestedErr) return nestedErr;
        } else {
          const deepErr = validateNestedParens(innerToks);
          if (deepErr) return deepErr;
        }
      }
    }
    return null;
  };

  const validateSingleSelectBranch = (
    branchToks: TopLevelToken[],
    rawSql: string,
    localCtes: Map<string, Set<string> | null>
  ): string | null => {
    const nestedErr = validateNestedParens(branchToks);
    if (nestedErr) return nestedErr;

    if (
      branchToks.length === 0 ||
      branchToks[0].type !== 'WORD' ||
      branchToks[0].raw.toUpperCase() !== 'SELECT'
    ) {
      return null;
    }

    let projStart = 1;
    if (
      projStart < branchToks.length &&
      branchToks[projStart].type === 'WORD' &&
      (branchToks[projStart].raw.toUpperCase() === 'DISTINCT' ||
        branchToks[projStart].raw.toUpperCase() === 'ALL')
    ) {
      projStart++;
    }

    let fromIdx = -1;
    let whereIdx = -1;
    let groupIdx = -1;
    let havingIdx = -1;
    let orderOrLimitIdx = branchToks.length;

    for (let i = projStart; i < branchToks.length; i++) {
      const t = branchToks[i];
      if (t.type !== 'WORD') continue;
      const up = t.raw.toUpperCase();
      if (up === 'FROM' && fromIdx === -1) {
        fromIdx = i;
      } else if (up === 'WHERE' && whereIdx === -1) {
        whereIdx = i;
      } else if (
        up === 'GROUP' &&
        groupIdx === -1 &&
        i + 1 < branchToks.length &&
        branchToks[i + 1].type === 'WORD' &&
        branchToks[i + 1].raw.toUpperCase() === 'BY'
      ) {
        groupIdx = i;
      } else if (up === 'HAVING' && havingIdx === -1) {
        havingIdx = i;
      } else if (
        (up === 'ORDER' &&
          i + 1 < branchToks.length &&
          branchToks[i + 1].type === 'WORD' &&
          branchToks[i + 1].raw.toUpperCase() === 'BY') ||
        up === 'LIMIT' ||
        up === 'OFFSET'
      ) {
        orderOrLimitIdx = i;
        break;
      }
    }

    const projEnd =
      fromIdx !== -1
        ? fromIdx
        : whereIdx !== -1
        ? whereIdx
        : groupIdx !== -1
        ? groupIdx
        : havingIdx !== -1
        ? havingIdx
        : orderOrLimitIdx;

    const projToks = branchToks.slice(projStart, projEnd);
    const selectAliases = extractSelectAliasEntries(projToks, rawSql);
    if (selectAliases.size === 0) return null;

    let fromCols = new Set<string>();
    let unknownSource = false;
    if (fromIdx !== -1) {
      const fromEnd =
        whereIdx !== -1
          ? whereIdx
          : groupIdx !== -1
          ? groupIdx
          : havingIdx !== -1
          ? havingIdx
          : orderOrLimitIdx;
      const info = collectFromColumns(branchToks.slice(fromIdx + 1, fromEnd), getTableColumns, localCtes);
      fromCols = info.cols;
      unknownSource = info.unknownSource;
    }

    // Nếu bảng trong FROM không tồn tại (unknownSource && fromCols.size === 0), để SQLite báo lỗi bảng không tồn tại
    if (unknownSource && fromCols.size === 0) {
      return null;
    }

    const checkClauseTokens = (clauseName: string, clauseToks: TopLevelToken[]): string | null => {
      for (let i = 0; i < clauseToks.length; i++) {
        const tok = clauseToks[i];
        if (tok.type === 'PAREN' && tok.inner) {
          const innerToks = tokenizeTopLevelSql(tok.inner);
          const isSubquery =
            innerToks.length > 0 &&
            innerToks[0].type === 'WORD' &&
            (innerToks[0].raw.toUpperCase() === 'SELECT' || innerToks[0].raw.toUpperCase() === 'WITH');
          if (!isSubquery) {
            const innerErr = checkClauseTokens(clauseName, innerToks);
            if (innerErr) return innerErr;
          }
          continue;
        }
        if (tok.type !== 'WORD' && tok.type !== 'IDENT') continue;
        if (tok.type === 'WORD' && RESERVED_CLAUSE_KEYWORDS.has(tok.raw.toUpperCase())) continue;

        // Bỏ qua nếu là cột có tiền tố tên bảng (tbl.col) hoặc là tên hàm fn(...)
        const prev = i > 0 ? clauseToks[i - 1] : null;
        const next = i + 1 < clauseToks.length ? clauseToks[i + 1] : null;
        if (prev && prev.type === 'OP' && prev.raw === '.') continue;
        if (next && next.type === 'PAREN') continue;

        const nameLower = unquoteSqlIdent(tok.raw).toLowerCase();
        const aliasEntry = selectAliases.get(nameLower);
        if (aliasEntry && !fromCols.has(nameLower)) {
          return (
            `Lỗi chuẩn ANSI SQL: Không thể sử dụng bí danh cột '${aliasEntry.alias}' (đặt ở SELECT) trong mệnh đề ${clauseName}. ` +
            `Theo thứ tự thực thi SQL chuẩn (FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY), ${clauseName} chạy trước SELECT nên bí danh '${aliasEntry.alias}' chưa được tạo ra. ` +
            `Hãy thay '${aliasEntry.alias}' bằng biểu thức gốc '${aliasEntry.expr}'.`
          );
        }
      }
      return null;
    };

    if (whereIdx !== -1) {
      const whereEnd = groupIdx !== -1 ? groupIdx : havingIdx !== -1 ? havingIdx : orderOrLimitIdx;
      const err = checkClauseTokens('WHERE', branchToks.slice(whereIdx + 1, whereEnd));
      if (err) return err;
    }

    if (groupIdx !== -1) {
      const groupEnd = havingIdx !== -1 ? havingIdx : orderOrLimitIdx;
      const err = checkClauseTokens('GROUP BY', branchToks.slice(groupIdx + 2, groupEnd));
      if (err) return err;
    }

    if (havingIdx !== -1) {
      const err = checkClauseTokens('HAVING', branchToks.slice(havingIdx + 1, orderOrLimitIdx));
      if (err) return err;
    }

    return null;
  };

  const validateQueryTokens = (
    qToks: TopLevelToken[],
    rawSql: string,
    parentCtes: Map<string, Set<string> | null>
  ): string | null => {
    const localCtes = new Map<string, Set<string> | null>(parentCtes);
    let idx = 0;

    // Parse CTE: WITH [RECURSIVE] name [(cols)] AS (...)
    if (idx < qToks.length && qToks[idx].type === 'WORD' && qToks[idx].raw.toUpperCase() === 'WITH') {
      idx++;
      if (idx < qToks.length && qToks[idx].type === 'WORD' && qToks[idx].raw.toUpperCase() === 'RECURSIVE') {
        idx++;
      }
      while (idx < qToks.length) {
        if (qToks[idx].type !== 'WORD' && qToks[idx].type !== 'IDENT') break;
        const cteName = unquoteSqlIdent(qToks[idx].raw).toLowerCase();
        idx++;

        let explicitCols: Set<string> | null = null;
        if (idx < qToks.length && qToks[idx].type === 'PAREN') {
          const explicitInner = qToks[idx].inner;
          if (explicitInner) {
            explicitCols = new Set(
              explicitInner
                .split(',')
                .map((c) => unquoteSqlIdent(c.trim()).toLowerCase())
                .filter(Boolean)
            );
          }
          idx++;
        }

        if (idx < qToks.length && qToks[idx].type === 'WORD' && qToks[idx].raw.toUpperCase() === 'AS') {
          idx++;
        }
        if (idx < qToks.length && qToks[idx].type === 'PAREN') {
          const cteInnerSql = qToks[idx].inner;
          if (cteInnerSql) {
            const cteInnerToks = tokenizeTopLevelSql(cteInnerSql);
            const cteErr = validateQueryTokens(cteInnerToks, cteInnerSql, localCtes);
            if (cteErr) return cteErr;

            if (explicitCols) {
              localCtes.set(cteName, explicitCols);
            } else {
              const exposed = extractExposedColumnsFromQueryTokens(cteInnerToks, cteInnerSql, getTableColumns, localCtes);
              localCtes.set(cteName, exposed.unknownSource && exposed.cols.size === 0 ? null : exposed.cols);
            }
          }
          idx++;
        }

        if (idx < qToks.length && qToks[idx].type === 'OP' && qToks[idx].raw === ',') {
          idx++;
          continue;
        }
        break;
      }
    }

    const mainToks = qToks.slice(idx);
    if (mainToks.length === 0) return null;

    // Split UNION / INTERSECT / EXCEPT branches
    const branches: TopLevelToken[][] = [];
    let curBranch: TopLevelToken[] = [];
    for (let i = 0; i < mainToks.length; i++) {
      const t = mainToks[i];
      if (
        t.type === 'WORD' &&
        (t.raw.toUpperCase() === 'UNION' ||
          t.raw.toUpperCase() === 'INTERSECT' ||
          t.raw.toUpperCase() === 'EXCEPT')
      ) {
        if (curBranch.length > 0) branches.push(curBranch);
        curBranch = [];
        if (
          t.raw.toUpperCase() === 'UNION' &&
          i + 1 < mainToks.length &&
          mainToks[i + 1].type === 'WORD' &&
          mainToks[i + 1].raw.toUpperCase() === 'ALL'
        ) {
          i++;
        }
        continue;
      }
      curBranch.push(t);
    }
    if (curBranch.length > 0) branches.push(curBranch);

    for (const br of branches) {
      const err = validateSingleSelectBranch(br, rawSql, localCtes);
      if (err) return err;
    }
    return null;
  };

  // Validate top-level SELECT / WITH, or INSERT/CREATE ... SELECT
  const firstUp = tokens[0].type === 'WORD' ? tokens[0].raw.toUpperCase() : '';
  if (firstUp === 'SELECT' || firstUp === 'WITH') {
    return validateQueryTokens(tokens, sql, cteColumnsMap);
  }

  // For INSERT INTO ... SELECT ... or CREATE VIEW/TABLE ... AS SELECT ...
  for (let i = 1; i < tokens.length; i++) {
    if (
      tokens[i].type === 'WORD' &&
      (tokens[i].raw.toUpperCase() === 'SELECT' || tokens[i].raw.toUpperCase() === 'WITH')
    ) {
      return validateQueryTokens(tokens.slice(i), sql, cteColumnsMap);
    }
  }

  return validateNestedParens(tokens);
}

export async function executeSql(query: string, presetKey: string = 'hoc_sinh'): Promise<ExecutionResult> {
  const startTime = performance.now();
  try {
    if (!sqlDbInstance) {
      await initSqlEngine(presetKey);
    }

    const trimmed = query.trim();
    if (!trimmed) {
      return { success: false, error: 'Câu lệnh SQL trống.' };
    }

    const notices: string[] = [];
    const tableResults: SqlResultTable[] = [];
    const rawStatements = splitSqlStatements(trimmed);
    let executedNonEmptyCount = 0;

    for (const rawStmt of rawStatements) {
      // 1. Support MySQL comments starting with '#'
      let processed = rawStmt.replace(/(^|\n)\s*#(.*)/g, '$1--$2');

      // 2. Intercept CREATE DATABASE [IF NOT EXISTS] <name>
      const createDbRegex = /CREATE\s+(?:DATABASE|SCHEMA)\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"']?[\w]+[`"']?)\s*;?/gi;
      const createDbMatch = createDbRegex.exec(processed);
      if (createDbMatch) {
        const dbName = createDbMatch[1].replace(/[`"']/g, '');
        currentDbName = dbName;
        const initSqlJs = (window as any).initSqlJs;
        if (initSqlJs) {
          const SQL = await initSqlJs({
            locateFile: (file: string) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`,
          });
          sqlDbInstance = new SQL.Database();
        }
        notices.push(
          `⚡ [HeidiSQL / SGK Kết nối tri thức]: Đã khởi tạo cơ sở dữ liệu '${dbName}' thành công trong bộ nhớ tạm (In-Memory). Dữ liệu sẽ tự giải phóng khi bạn đóng trình duyệt.`
        );
        processed = processed.replace(createDbRegex, '');
        executedNonEmptyCount++;
      }

      // 3. Intercept USE <name>
      const useDbRegex = /USE\s+([`"']?[\w]+[`"']?)\s*;?/gi;
      const useDbMatch = useDbRegex.exec(processed);
      if (useDbMatch) {
        const dbName = useDbMatch[1].replace(/[`"']/g, '');
        currentDbName = dbName;
        notices.push(`ℹ️ [HeidiSQL]: Đang làm việc trên cơ sở dữ liệu '${dbName}'.`);
        processed = processed.replace(useDbRegex, '');
        executedNonEmptyCount++;
      }

      // 4. Intercept SHOW DATABASES
      processed = processed.replace(/\bSHOW\s+DATABASES\s*;?/gi, `SELECT '${currentDbName}' AS 'Database';`);

      // 5. Intercept SHOW TABLES
      processed = processed.replace(
        /\bSHOW\s+TABLES\s*;?/gi,
        `SELECT name AS Tables_in_${currentDbName || 'database'} FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`
      );

      // 6. Intercept DESCRIBE <table> or DESC <table>
      let isDescribe = false;
      let describeTable = '';
      const descRegex = /\b(?:DESCRIBE|DESC)\s+([`"']?[\w]+[`"']?)\s*;?/gi;
      const descMatch = descRegex.exec(processed);
      if (descMatch) {
        isDescribe = true;
        describeTable = descMatch[1].replace(/[`"']/g, '');
        processed = processed.replace(descRegex, `PRAGMA table_info(${describeTable});`);
      }

      // 7. Normalize MySQL AUTO_INCREMENT to SQLite AUTOINCREMENT
      processed = processed.replace(/\bINT(?:EGER)?\s+AUTO_INCREMENT\s+PRIMARY\s+KEY\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
      processed = processed.replace(/\bINT(?:EGER)?\s+PRIMARY\s+KEY\s+AUTO_INCREMENT\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
      processed = processed.replace(/\bAUTO_INCREMENT\b/gi, 'AUTOINCREMENT');

      // Strip SQL comments to check if any actual statement remains
      const noComments = processed
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/--.*$/gm, '')
        .trim();
      if (!noComments) {
        continue;
      }

      // Enforce ANSI SQL execution order: disallow SELECT column aliases inside WHERE, GROUP BY, and HAVING
      const ansiAliasErr = validateAnsiSqlSelectAliases(processed.trim(), (tblName: string) => {
        try {
          const safeIdent = `"${tblName.replace(/"/g, '""')}"`;
          const infoRes = sqlDbInstance.exec(`PRAGMA table_info(${safeIdent});`);
          const rows: any[][] = infoRes?.[0]?.values || [];
          const cols: string[] = infoRes?.[0]?.columns || [];
          const idxName = cols.indexOf('name');
          return idxName >= 0 ? rows.map((r) => String(r[idxName] ?? '')) : [];
        } catch {
          return [];
        }
      });
      if (ansiAliasErr) {
        return {
          success: false,
          error: ansiAliasErr,
          time: `${(performance.now() - startTime).toFixed(1)}ms`,
        };
      }

      executedNonEmptyCount++;
      const resList = sqlDbInstance.exec(processed.trim());
      if (!resList || resList.length === 0) {
        continue;
      }

      const stmtLabel = rawStmt
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|\n)\s*(?:--|#)[^\n]*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      for (const item of resList) {
        if (isDescribe && item.columns.includes('cid') && item.columns.includes('name')) {
          const nameIdx = item.columns.indexOf('name');
          const typeIdx = item.columns.indexOf('type');
          const notnullIdx = item.columns.indexOf('notnull');
          const dfltIdx = item.columns.indexOf('dflt_value');
          const pkIdx = item.columns.indexOf('pk');

          const formattedColumns = ['Field', 'Type', 'Null', 'Key', 'Default'];
          const formattedRows = item.values.map((row: any[]) => [
            row[nameIdx],
            row[typeIdx] || 'TEXT',
            row[notnullIdx] === 1 ? 'NO' : 'YES',
            row[pkIdx] >= 1 ? 'PRI' : '',
            row[dfltIdx] !== null && row[dfltIdx] !== undefined ? String(row[dfltIdx]) : 'NULL',
          ]);

          tableResults.push({
            index: tableResults.length + 1,
            title: `Cấu trúc bảng '${describeTable}'`,
            columns: formattedColumns,
            rows: formattedRows,
            rowCount: formattedRows.length,
          });
        } else {
          tableResults.push({
            index: tableResults.length + 1,
            title: stmtLabel || undefined,
            columns: item.columns,
            rows: item.values,
            rowCount: item.values.length,
          });
        }
      }
    }

    const totalDuration = (performance.now() - startTime).toFixed(1);
    const notice = notices.length > 0 ? Array.from(new Set(notices)).join('\n') : undefined;

    if (executedNonEmptyCount === 0) {
      return { success: false, error: 'Câu lệnh SQL chỉ chứa chú thích hoặc rỗng.' };
    }

    if (tableResults.length === 0) {
      return {
        success: true,
        notice,
        stdout: notice
          ? `${notice}\n\n✓ Lệnh DDL/DML đã thực thi thành công trong ${totalDuration}ms.`
          : `Thực thi thành công trong ${totalDuration}ms. (Câu lệnh DDL/DML đã hoàn tất. Bạn có thể dùng SELECT để xem dữ liệu).`,
        time: `${totalDuration}ms`,
        tableData: { columns: [], rows: [], rowCount: 0 },
        tableResults: [],
      };
    }

    const lastTable = tableResults[tableResults.length - 1];
    const totalRows = tableResults.reduce((sum, t) => sum + t.rowCount, 0);
    const summaryLine =
      tableResults.length > 1
        ? `Trả về ${tableResults.length} bảng kết quả (tổng ${totalRows} hàng) trong ${totalDuration}ms.`
        : `Trả về ${lastTable.rowCount} hàng trong ${totalDuration}ms.`;

    return {
      success: true,
      notice,
      stdout: notice ? `${notice}\n\n✓ ${summaryLine}` : summaryLine,
      time: `${totalDuration}ms`,
      tableData: {
        columns: lastTable.columns,
        rows: lastTable.rows,
        rowCount: lastTable.rowCount,
      },
      tableResults,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Lỗi thực thi câu lệnh SQL.',
      time: `${(performance.now() - startTime).toFixed(1)}ms`,
    };
  }
}

const SQL_MUTATING_KEYWORDS = new Set([
  'CREATE',
  'INSERT',
  'UPDATE',
  'DELETE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'REPLACE',
]);

/**
 * Phân loại chuỗi lệnh SQL: xác định xem lô lệnh có chứa thao tác làm thay đổi cấu trúc/dữ liệu CSDL hay không.
 */
export function classifySqlBatch(sql: string): { isMutating: boolean; commandLabel: string } {
  const withoutCommentsAndStrings = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|\n)\s*#.*$/gm, '$1 ')
    .replace(/--.*$/gm, ' ')
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:""|[^"])*"/g, '""');

  const statements = withoutCommentsAndStrings
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  const keywords: string[] = [];
  for (const stmt of statements) {
    const match = /^([A-Za-z_]+)/.exec(stmt);
    if (match) {
      keywords.push(match[1].toUpperCase());
    }
  }

  const isMutating = keywords.some((kw) => SQL_MUTATING_KEYWORDS.has(kw));
  const uniqueKeywords = Array.from(new Set(keywords));
  const commandLabel =
    uniqueKeywords.length === 0
      ? 'SQL'
      : uniqueKeywords.length === 1
      ? uniqueKeywords[0]
      : uniqueKeywords.slice(0, 2).join('+');

  return { isMutating, commandLabel };
}

/**
 * Lấy ảnh chụp tất cả các bảng, cấu trúc cột và dữ liệu hiện có trong CSDL SQLite (sql.js).
 */
export async function getSqlDatabaseSnapshot(
  presetKey: string = currentPresetKey,
  maxRowsPerTable: number = 200
): Promise<SqlDatabaseSnapshot> {
  if (!sqlDbInstance) {
    await initSqlEngine(presetKey);
  }

  const tables: SqlTableSnapshot[] = [];
  const listRes = sqlDbInstance.exec(
    `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid;`
  );
  const tableNames: string[] =
    listRes?.[0]?.values?.map((row: any[]) => String(row[0])).filter(Boolean) || [];

  for (const tableName of tableNames) {
    const safeIdent = `"${tableName.replace(/"/g, '""')}"`;

    const infoRes = sqlDbInstance.exec(`PRAGMA table_info(${safeIdent});`);
    const infoRows: any[][] = infoRes?.[0]?.values || [];
    const infoCols: string[] = infoRes?.[0]?.columns || [];
    const idxName = infoCols.indexOf('name');
    const idxType = infoCols.indexOf('type');
    const idxNotNull = infoCols.indexOf('notnull');
    const idxDflt = infoCols.indexOf('dflt_value');
    const idxPk = infoCols.indexOf('pk');

    const columns: SqlTableColumnInfo[] = infoRows.map((r) => ({
      name: String(r[idxName] ?? ''),
      type: String(r[idxType] || 'TEXT'),
      notnull: r[idxNotNull] === 1,
      pk: Number(r[idxPk] || 0) >= 1,
      defaultValue: r[idxDflt] !== null && r[idxDflt] !== undefined ? String(r[idxDflt]) : null,
    }));

    const countRes = sqlDbInstance.exec(`SELECT COUNT(*) FROM ${safeIdent};`);
    const totalRows = Number(countRes?.[0]?.values?.[0]?.[0] ?? 0);

    const dataRes = sqlDbInstance.exec(`SELECT * FROM ${safeIdent} LIMIT ${maxRowsPerTable};`);
    const rows: any[][] = dataRes?.[0]?.values || [];

    tables.push({
      name: tableName,
      columns,
      rows,
      totalRows,
      truncated: totalRows > rows.length,
    });
  }

  return {
    dbName: currentDbName,
    presetKey: currentPresetKey,
    tables,
  };
}

// Helpers to safely convert UTF-8 <-> Base64 (supporting Vietnamese & non-ASCII)
function utf8ToBase64(str: string): string {
  try {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch {
    return btoa(unescape(encodeURIComponent(str)));
  }
}

function base64ToUtf8(str?: string | null): string {
  if (!str) return '';
  try {
    const binary = atob(str.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    try {
      return decodeURIComponent(escape(atob(str.trim())));
    } catch {
      return str;
    }
  }
}

// Judge0 Public CE API for C++ and Python (Using Base64 encoding for full Unicode/Vietnamese support)
export async function executeJudge0(
  sourceCode: string,
  language: 'cpp' | 'python',
  stdin: string = ''
): Promise<ExecutionResult> {
  // Judge0 CE language IDs:
  // 54: C++ (GCC 9.2.0)
  // 71: Python (3.8.1)
  const languageId = language === 'cpp' ? 54 : 71;

  try {
    const b64Code = utf8ToBase64(sourceCode);
    const b64Stdin = stdin && stdin.trim() ? utf8ToBase64(stdin) : undefined;

    const response = await fetch('https://ce.judge0.com/submissions?base64_encoded=true&wait=true', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source_code: b64Code,
        language_id: languageId,
        stdin: b64Stdin,
        cpu_time_limit: 5.0,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsedErr = errText;
      try {
        const jsonErr = JSON.parse(errText);
        parsedErr = jsonErr.error || jsonErr.message || errText;
      } catch {}
      return {
        success: false,
        error: `Lỗi kết nối máy chủ biên dịch: HTTP ${response.status} - ${parsedErr}`,
      };
    }

    let data = await response.json();

    // If Judge0 queued the job, poll up to 10 times (every 600ms) until completion
    let retries = 0;
    while ((data.status?.id === 1 || data.status?.id === 2) && data.token && retries < 12) {
      await new Promise((r) => setTimeout(r, 600));
      try {
        const pollRes = await fetch(`https://ce.judge0.com/submissions/${data.token}?base64_encoded=true`);
        if (pollRes.ok) {
          data = await pollRes.json();
        }
      } catch {}
      retries++;
    }

    // Judge0 status IDs:
    // 3: Accepted
    // 4: Wrong Answer
    // 5: Time Limit Exceeded
    // 6: Compilation Error
    // 7-12: Runtime Error, etc.
    const isSuccess = data.status?.id === 3;
    const compileErr = base64ToUtf8(data.compile_output);
    const stdout = base64ToUtf8(data.stdout);
    const stderr = base64ToUtf8(data.stderr);
    const message = base64ToUtf8(data.message);

    let errorDesc = !isSuccess ? data.status?.description || 'Chạy không thành công' : undefined;
    if (message && errorDesc) {
      errorDesc = `${errorDesc}: ${message}`;
    }

    return {
      success: isSuccess,
      stdout: stdout,
      stderr: stderr,
      compileOutput: compileErr,
      time: data.time ? `${data.time}s` : undefined,
      memory: data.memory,
      error: errorDesc,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Không thể kết nối đến máy chủ thực thi code.',
    };
  }
}

// HTML / CSS Live Preview Helper
export function buildHtmlPreviewDocument(html: string, css: string): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Preview</title>
  <style>
    /* Reset default margin */
    * { box-sizing: border-box; }
    body { margin: 0; padding: 12px; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif; }
    ${css}
  </style>
</head>
<body>
  ${html}
</body>
</html>`;
}
