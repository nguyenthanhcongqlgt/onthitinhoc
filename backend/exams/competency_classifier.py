import re
from typing import Iterable, Optional


VALID_COMPETENCY_CATEGORIES = (
    'PROG_BASIC',
    'ALGO_DS',
    'OPTIMIZATION',
    'DB_NETWORK',
    'ICT_APP',
)


# Weighted keyword rules: (compiled_regex, weight)
_CATEGORY_RULES = {
    'DB_NETWORK': [
        (re.compile(r'\b(sql|mysql|sqlite|postgresql|nosql|rdbms|csdl|cơ\s*sở\s*dữ\s*liệu|hệ\s*quản\s*trị)\b', re.I), 4),
        (re.compile(r'\b(select\s+.+\s+from|inner\s+join|left\s+join|right\s+join|group\s+by|order\s+by|create\s+table|drop\s+table|alter\s+table|insert\s+into|delete\s+from)\b', re.I), 5),
        (re.compile(r'\b(primary\s+key|foreign\s+key|khóa\s*chính|khóa\s*ngoại|bản\s*ghi|thuộc\s*tính|truy\s*vấn|chỉ\s*mục|liên\s*kết\s*bảng|quan\s*hệ|chuẩn\s*hóa)\b', re.I), 3),
        (re.compile(r'\b(mạng\s*máy\s*tính|giao\s*thức|protocol|tcp/ip|tcp|udp|http|https|ftp|smtp|dns|dhcp|ipv4|ipv6|địa\s*chỉ\s*ip|địa\s*chỉ\s*mac|subnet)\b', re.I), 4),
        (re.compile(r'\b(router|switch|hub|modem|access\s*point|bộ\s*định\s*tuyến|bộ\s*chuyển\s*mạch|mô\s*hình\s*osi|tầng\s*mạng|tầng\s*vận\s*chuyển|gói\s*tin|băng\s*thông|lan|wan|man)\b', re.I), 3),
        (re.compile(r'\b(an\s*toàn\s*thông\s*tin|bảo\s*mật|tường\s*lửa|firewall|phishing|malware|ransomware|ddos|xss|sql\s*injection|ssl|tls|2fa|xác\s*thực|cookie|mã\s*hóa)\b', re.I), 3),
    ],
    'ICT_APP': [
        (re.compile(r'\b(html|html5|css|css3|stylesheet|flexbox|css\s*grid|responsive|trang\s*web|website|siêu\s*liên\s*kết|hyperlink|biểu\s*mẫu|thẻ\s*html)\b', re.I), 4),
        (re.compile(r'<\s*(?:html|head|body|div|span|p|a|img|table|tr|td|th|ul|ol|li|form|input|link|style|h[1-6])\b', re.I), 4),
        (re.compile(r'\b(excel|bảng\s*tính|word|soạn\s*thảo\s*văn\s*bản|powerpoint|trình\s*chiếu|vlookup|hlookup|average|sumif|countif)\b', re.I), 4),
        (re.compile(r'=\s*(?:sum|average|count|if|max|min|vlookup|countif|sumif)\s*\(', re.I), 5),
        (re.compile(r'\b(bitmap|raster|vector|svg|png|jpeg|jpg|pixel|điểm\s*ảnh|độ\s*phân\s*giải|rgb|cmyk|gimp|photoshop|inkscape|đa\s*phương\s*tiện|chỉnh\s*sửa\s*ảnh|biên\s*tập\s*video)\b', re.I), 4),
        (re.compile(r'\b(trí\s*tuệ\s*nhân\s*tạo|học\s*máy|machine\s*learning|deep\s*learning|đạo\s*đức\s*số|bản\s*quyền|văn\s*hóa\s*số|ứng\s*xử\s*trên\s*mạng|tin\s*học\s*ứng\s*dụng)\b', re.I), 3),
        (re.compile(r'\b(hệ\s*điều\s*hành|windows|linux|ubuntu|cpu|ram|rom|ssd|hdd|phần\s*cứng|thiết\s*bị\s*ngoại\s*vi|cổng\s*logic|ascii|unicode|số\s*hóa|nhị\s*phân|thập\s*lục\s*phân|điện\s*toán\s*đám\s*mây)\b', re.I), 2),
    ],
    'OPTIMIZATION': [
        (re.compile(r'(độ\s*phức\s*tạp|big[\s\-]*o|thời\s*gian\s*chạy|không\s*gian\s*bộ\s*nhớ|trường\s*hợp\s*xấu\s*nhất|trường\s*hợp\s*trung\s*bình|tối\s*ưu\s*hóa|cải\s*tiến\s*thuật\s*toán)', re.I), 4),
        (re.compile(r'O\s*\(\s*(?:1|n|n\s*\^\s*\d|n\s*log\s*n|n\s*\\log\s*n|log\s*n|\\log\s*n|2\s*\^\s*n|v\s*\+\s*e|v\^2|\(v\s*\+\s*e\))\b', re.I), 5),
        (re.compile(r'\b(quy\s*hoạch\s*động|dynamic\s*programming|memoization|bảng\s*phương\s*án|bài\s*toán\s*con\s*gối\s*nhau|tham\s*lam|greedy|cái\s*túi|knapsack|dãy\s*con\s*tăng|xâu\s*con\s*chung)\b', re.I), 4),
        (re.compile(r'\b(chi\s*phí\s*tính\s*toán|giới\s*hạn\s*thời\s*gian|tìm\s*kiếm\s*tam\s*phân|chia\s*căn|mo\'s\s*algorithm)\b', re.I), 3),
    ],
    'ALGO_DS': [
        (re.compile(r'\b(ngăn\s*xếp|stack|lifo|hàng\s*đợi|queue|fifo|danh\s*sách\s*liên\s*kết|linked\s*list|cây\s*nhị\s*phân|binary\s*tree|bst|heap|min\-heap|max\-heap|bảng\s*băm|hash\s*table|dsu|disjoint\s*set|segment\s*tree|fenwick|trie)\b', re.I), 4),
        (re.compile(r'\b(đồ\s*thị|graph|ma\s*trận\s*kề|danh\s*sách\s*kề|cây\s*khung|spanning\s*tree|đường\s*đi\s*ngắn\s*nhất|chu\s*trình\s*âm|dijkstra|bellman[\-\s]*ford|floyd|kruskal|prim|dfs|bfs|duyệt\s*chiều\s*sâu|duyệt\s*chiều\s*rộng|topological|euler|hamilton)\b', re.I), 4),
        (re.compile(r'\b(tìm\s*kiếm\s*nhị\s*phân|binary\s*search|sắp\s*xếp\s*nhanh|quicksort|mergesort|sắp\s*xếp\s*trộn|heapsort|bubble\s*sort|insertion\s*sort|selection\s*sort|sắp\s*xếp\s*nổi\s*bọt|sắp\s*xếp\s*chèn|sắp\s*xếp\s*chọn)\b', re.I), 4),
        (re.compile(r'\b(chia\s*để\s*trị|divide\s*and\s*conquer|quay\s*lui|backtracking|nhánh\s*cận|sàng\s*nguyên\s*tố|euclid|lũy\s*thừa\s*nhị\s*phân|hai\s*con\s*trỏ|two\s*pointers|cửa\s*sổ\s*trượt|sliding\s*window|mảng\s*cộng\s*dồn|prefix\s*sum|thuật\s*toán)\b', re.I), 3),
    ],
    'PROG_BASIC': [
        (re.compile(r'\b(cú\s*pháp|biến|kiểu\s*dữ\s*liệu|vòng\s*lặp|câu\s*lệnh\s*rẽ\s*nhánh|hàm\s*con|tham\s*trị|tham\s*biến|đệ\s*quy|xâu\s*ký\s*tự|mảng\s*1\s*chiều|mảng\s*2\s*chiều|đọc\s*tệp|ghi\s*tệp)\b', re.I), 3),
        (re.compile(r'\b(python|c\+\+|cpp|pascal|def\s+\w+|int\s+main|cout\s*<<|cin\s*>>|printf|scanf|print\s*\(|range\s*\(|for\s+\w+\s+in|while\s+|if\s+.*:|elif\b)\b', re.I), 2),
        (re.compile(r'\b(kết\s*quả\s*in\s*ra|giá\s*trị\s*của\s*biến|chương\s*trình\s*sau|đoạn\s*mã\s*sau|lệnh\s*sau)\b', re.I), 1),
    ],
}


def infer_competency_category(
    content: str,
    code_snippet: str = '',
    code_language: str = '',
    branch: str = 'COMMON',
    options_texts: Optional[Iterable[str]] = None,
    explanation: str = '',
) -> str:
    """
    Infers the most appropriate CompetencyCategory from question text, code, options, and branch.
    Returns one of: PROG_BASIC, ALGO_DS, OPTIMIZATION, DB_NETWORK, ICT_APP.
    """
    prompt_text = '\n'.join([content or '', code_snippet or '', explanation or ''])
    options_text = '\n'.join(str(t) for t in options_texts if t) if options_texts else ''

    scores = {cat: 0 for cat in VALID_COMPETENCY_CATEGORIES}

    for cat, rules in _CATEGORY_RULES.items():
        for pattern, weight in rules:
            # Weight question stem, code snippet, and explanation higher than option distractors
            prompt_matches = pattern.findall(prompt_text)
            if prompt_matches:
                scores[cat] += (weight * 2) * min(len(prompt_matches), 2)
            if options_text:
                option_matches = pattern.findall(options_text)
                if option_matches:
                    scores[cat] += weight * min(len(option_matches), 2)

    lang = (code_language or '').strip().lower()
    if lang == 'sql':
        scores['DB_NETWORK'] += 6
    elif lang in ('html', 'css', 'html5', 'css3'):
        scores['ICT_APP'] += 6

    br = (branch or 'COMMON').upper()
    if br == 'ICT':
        scores['ICT_APP'] += 2
        scores['DB_NETWORK'] += 2
    elif br == 'CS':
        scores['ALGO_DS'] += 1
        scores['OPTIMIZATION'] += 1

    # Pick highest-scoring category; tie-break favors more specific topics over PROG_BASIC
    priority = {
        'DB_NETWORK': 5,
        'ICT_APP': 4,
        'OPTIMIZATION': 3,
        'ALGO_DS': 2,
        'PROG_BASIC': 1,
    }
    best_cat = max(
        VALID_COMPETENCY_CATEGORIES,
        key=lambda c: (scores[c], priority[c]),
    )
    if scores[best_cat] <= 0:
        if br == 'ICT':
            return 'ICT_APP'
        if br == 'CS':
            return 'ALGO_DS'
        return 'PROG_BASIC'
    return best_cat
