"""Tách chương/bài theo nội dung văn bản (dùng cho PDF scan đã OCR hoặc PDF không có mục lục).

Cấu trúc thường gặp trong giáo trình y khoa tiếng Việt:

    PHẦN II            <- tiêu đề phần (tuỳ chọn)
    CẤP CỨU
    SỐC PHẢN VỆ        <- tiêu đề bài: dòng IN HOA
    Vũ Văn Đính        <- tác giả (tuỳ chọn)
    I. ĐẠI CƯƠNG       <- mục La Mã đầu tiên => bắt đầu một bài mới
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# "I. ĐẠI CƯƠNG", "I - ĐỊNH NGHĨA"; OCR đôi khi đọc "I." thành "1." hoặc "l."
FIRST_SECTION_RE = re.compile(r"^\s*(?P<num>[I1l])\s*[\.\-:)]\s*(?P<rest>.+)$")
FIRST_SECTION_WORDS = ("ĐẠI CƯƠNG", "ĐỊNH NGHĨA", "KHÁI NIỆM", "MỞ ĐẦU", "DỊCH TỄ")
PART_RE = re.compile(r"^\s*ph[aầẩấạ]n(\b|(?=\s*[IVXL\d]))", re.IGNORECASE)
NUMBERED_RE = re.compile(r"^\s*([IVXL]+|\d+(\.\d+)*)\s*[\.\-:)]\s+")
NOISE_STRIP = " \t:;.,-_—–~^`'\"»«*|"


@dataclass
class SplitChapter:
    title: str
    section: str
    page_start: int
    page_end: int
    text: str


def _letters(s: str) -> list[str]:
    return [c for c in s if c.isalpha()]


def is_upper_line(s: str) -> bool:
    letters = _letters(s)
    if len(letters) < 3:
        return False
    return sum(c.isupper() for c in letters) / len(letters) >= 0.8


def is_noise(s: str) -> bool:
    return len(_letters(s)) < 2


def is_author_line(s: str) -> bool:
    """Tên người kiểu 'Vũ Văn Đính' hoặc 'Nguyễn Văn A, Trần Thị B'."""
    s = s.strip(NOISE_STRIP)
    if not s or PART_RE.match(s) or is_upper_line(s) or any(ch.isdigit() for ch in s):
        return False
    if s.endswith(":") or "(" in s:
        return False
    words = [w for w in re.split(r"[\s,;]+", s) if w]
    if not 2 <= len(words) <= 12:
        return False
    return all(w[0].isupper() for w in words if w[0].isalpha())


def is_numbered_heading(s: str) -> bool:
    """'II. XỬ TRÍ', '3.1. ...' là đề mục bên trong bài, không phải tên bài."""
    return bool(NUMBERED_RE.match(s))


def is_subtitle(s: str) -> bool:
    """Dòng phụ đề trong ngoặc ngay dưới tên bài, ví dụ '(Đợt cấp BPTM)'."""
    s = s.strip(NOISE_STRIP)
    return s.startswith("(") and len(s) <= 120


def is_first_section(s: str) -> bool:
    m = FIRST_SECTION_RE.match(s)
    if not m:
        return False
    rest = m.group("rest").strip(NOISE_STRIP)
    if m.group("num") == "I":
        return is_upper_line(rest)
    # "1." / "l." chỉ chấp nhận khi đi kèm các từ mở bài quen thuộc
    return any(rest.upper().startswith(w) for w in FIRST_SECTION_WORDS)


def split_by_content(page_texts: list[str], min_chapters: int = 2) -> list[SplitChapter]:
    lines: list[tuple[int, str]] = []  # (page 1-based, line)
    for pno, text in enumerate(page_texts, start=1):
        for ln in text.splitlines():
            ln = ln.strip()
            if ln:
                lines.append((pno, ln))

    def collect_title(j: int, lower: int) -> tuple[list[str], int, int]:
        """Gom các dòng tiêu đề đi ngược từ dòng j. Trả về (dòng tiêu đề, vị trí đầu, j dừng)."""
        title_lines: list[str] = []
        start = -1
        while j > lower:
            cand = lines[j][1]
            if PART_RE.match(cand) or is_numbered_heading(cand):
                break
            if is_noise(cand) or is_author_line(cand):
                j -= 1
                continue
            if is_upper_line(cand) or (is_subtitle(cand) and not title_lines):
                title_lines.insert(0, cand.strip(NOISE_STRIP))
                start = j
                j -= 1
                continue
            break
        return title_lines, start, j

    # 1) Tìm vị trí bắt đầu mỗi bài
    starts: list[tuple[int, str, str]] = []  # (line index, title, section)
    current_section = ""
    prev_marker = -1
    for i, (_, ln) in enumerate(lines):
        if not is_first_section(ln):
            continue
        lower = max(prev_marker, i - 10)
        title_lines, start, j = collect_title(i - 1, lower)
        if not title_lines:
            # Bài có đoạn mở đầu trước "I.": tìm ngược dòng tác giả ngay dưới tên bài
            for k in range(i - 1, max(prev_marker, i - 60), -1):
                if is_author_line(lines[k][1]) and k - 1 > prev_marker and is_upper_line(lines[k - 1][1]) \
                        and not is_numbered_heading(lines[k - 1][1]):
                    title_lines, start, j = collect_title(k - 1, max(prev_marker, k - 10))
                    break
        if start < 0:
            start = i
        # Dòng "PHẦN II" + tên phần nằm ngay trên tiêu đề bài
        if j > prev_marker and PART_RE.match(lines[j][1]):
            part_line = lines[j][1].strip(NOISE_STRIP)
            # Tên phần là dòng in hoa đầu tiên sau "PHẦN ..."; phần còn lại là tên bài
            if len(title_lines) >= 2:
                current_section = f"{part_line} {title_lines.pop(0)}"
            else:
                current_section = part_line
            start = j
        title = " ".join(title_lines).strip()
        prev_marker = i
        if not title and starts:
            # Không thấy tên bài: nhiều khả năng là mục "I." bị lặp trong cùng bài -> gộp vào bài trước
            continue
        starts.append((start, title, current_section))

    if len(starts) < min_chapters:
        return []

    # 2) Cắt văn bản theo vị trí bắt đầu
    chapters: list[SplitChapter] = []
    for k, (start, title, section) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        seg = lines[start:end]
        if not seg:
            continue
        chapters.append(SplitChapter(
            title=title or f"Bài {k + 1}",
            section=section,
            page_start=seg[0][0],
            page_end=seg[-1][0],
            text="\n".join(ln for _, ln in seg),
        ))
    return chapters
