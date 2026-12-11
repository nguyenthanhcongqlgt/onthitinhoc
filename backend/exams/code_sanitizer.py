import re
from typing import Tuple


_FENCE_OPEN_RE = re.compile(r'^[ \t]*```([a-zA-Z0-9_\+]*)[ \t]*$')
_FENCE_CLOSE_RE = re.compile(r'^[ \t]*```[ \t]*$')
_FENCE_BLOCK_RE = re.compile(r'```([a-zA-Z0-9_\+]*)[ \t]*\n([\s\S]*?)```')


def _normalize_lang(lang: str, fallback: str = 'python') -> str:
    l = (lang or '').strip().lower()
    if not l:
        return fallback or 'python'
    if l in ('c++', 'cplusplus'):
        return 'cpp'
    if l in ('html5', 'htm'):
        return 'html'
    if l == 'css3':
        return 'css'
    return l


def _heal_fence_string(text: str) -> str:
    if not text:
        return ''
    s = text.replace('\r\n', '\n').replace('\r', '\n')
    # Merge accidental double opening fences like ```python\n```python\n
    s = re.sub(
        r'^[ \t]*```([a-zA-Z0-9_\+]+)[ \t]*\n[ \t]*```([a-zA-Z0-9_\+]*)[ \t]*\n',
        lambda m: f"```{m.group(2) or m.group(1)}\n",
        s,
        flags=re.MULTILINE,
    )
    # Merge accidental double closing fences like bare ```\n```
    s = re.sub(
        r'^[ \t]*```[ \t]*\n[ \t]*```[ \t]*$',
        '```',
        s,
        flags=re.MULTILINE,
    )
    return s


def _strip_edge_fences(raw_code: str, current_lang: str) -> Tuple[str, str]:
    lines = raw_code.replace('\r\n', '\n').replace('\r', '\n').split('\n')
    lang = current_lang or 'python'
    changed = True
    while changed and lines:
        changed = False
        while lines and not lines[0].strip():
            lines.pop(0)
        while lines and not lines[-1].strip():
            lines.pop()
        if lines and _FENCE_OPEN_RE.match(lines[0]):
            m = _FENCE_OPEN_RE.match(lines[0])
            inner_lang = (m.group(1) if m else '').strip()
            if inner_lang:
                lang = _normalize_lang(inner_lang, lang)
            lines.pop(0)
            changed = True
        if lines and _FENCE_CLOSE_RE.match(lines[-1]):
            lines.pop()
            changed = True
    return '\n'.join(lines).rstrip(), lang


def sanitize_question_code_fields(
    content: str,
    code_snippet: str,
    code_language: str = 'python',
) -> Tuple[str, str, str]:
    """
    Làm sạch và tự phục hồi cặp (content, code_snippet, code_language) cho câu hỏi cũ:
    - Loại bỏ các khối code rỗng (vd: ```python\\n\\n```)
    - Gỡ các thẻ ``` bị lồng/nhân đôi do lỗi nạp lại trước đây
    - Chuẩn hóa khối đơn về raw code và giữ khối đa ngôn ngữ ở dạng ```lang\\n...\\n```
    - Dọn các dòng ``` mồ côi sót lại trong content
    """
    clean_content = (content or '').replace('\r\n', '\n').replace('\r', '\n')
    clean_lang = _normalize_lang(code_language, 'python')
    raw_snippet = (code_snippet or '').replace('\r\n', '\n').replace('\r', '\n')

    # 1. Nếu content có khối code đóng mở hoàn chỉnh và code_snippet đang rỗng, tách sang code_snippet
    if not raw_snippet.strip() and '```' in clean_content:
        healed_content = _heal_fence_string(clean_content)
        matches = list(_FENCE_BLOCK_RE.finditer(healed_content))
        if matches:
            extracted_blocks = []
            for m in matches:
                b_lang = _normalize_lang(m.group(1), clean_lang)
                b_code, b_lang = _strip_edge_fences(m.group(2), b_lang)
                if b_code.strip():
                    extracted_blocks.append((b_lang, b_code))
            clean_content = _FENCE_BLOCK_RE.sub('', healed_content)
            if len(extracted_blocks) > 1:
                raw_snippet = '\n\n'.join(f"```{l}\n{c}\n```" for l, c in extracted_blocks)
                clean_lang = extracted_blocks[0][0]
            elif len(extracted_blocks) == 1:
                raw_snippet = extracted_blocks[0][1]
                clean_lang = extracted_blocks[0][0]

    # 2. Dọn mọi dòng ``` mồ côi còn sót lại trong content
    if '```' in clean_content:
        filtered_c_lines = [
            ln for ln in clean_content.split('\n')
            if not _FENCE_OPEN_RE.match(ln) and not _FENCE_CLOSE_RE.match(ln)
        ]
        clean_content = '\n'.join(filtered_c_lines)

    clean_content = re.sub(r'\n{3,}', '\n\n', clean_content).strip()

    # 3. Làm sạch code_snippet
    if not raw_snippet.strip():
        return clean_content, '', clean_lang

    healed_snippet = _heal_fence_string(raw_snippet)
    block_matches = list(_FENCE_BLOCK_RE.finditer(healed_snippet))

    if block_matches:
        valid_blocks = []
        for m in block_matches:
            b_lang = _normalize_lang(m.group(1), clean_lang)
            b_code, b_lang = _strip_edge_fences(m.group(2), b_lang)
            if b_code.strip():
                valid_blocks.append((b_lang, b_code))

        # Kiểm tra xem ngoài các block đã khớp có code lẻ nằm bên ngoài không
        remainder = _FENCE_BLOCK_RE.sub('', healed_snippet)
        rem_code, rem_lang = _strip_edge_fences(remainder, clean_lang)
        if rem_code.strip():
            valid_blocks.append((rem_lang, rem_code))

        if not valid_blocks:
            clean_snippet = ''
        elif len(valid_blocks) == 1:
            clean_lang, clean_snippet = valid_blocks[0]
        else:
            clean_lang = valid_blocks[0][0]
            clean_snippet = '\n\n'.join(f"```{l}\n{c}\n```" for l, c in valid_blocks)
    else:
        clean_snippet, clean_lang = _strip_edge_fences(healed_snippet, clean_lang)
        if not clean_snippet.strip():
            clean_snippet = ''

    return clean_content, clean_snippet, clean_lang

