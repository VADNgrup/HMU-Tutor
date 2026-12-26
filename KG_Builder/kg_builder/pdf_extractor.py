"""Trích xuất text, chapter, image + caption từ PDF (tự OCR trang scan)."""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field

import pymupdf as fitz

from .chapter_splitter import split_by_content
from .ocr import TesseractOCR

log = logging.getLogger(__name__)

# Bookmark kiểu tên file ảnh do máy scan sinh ra, ví dụ "trang (25) [1600x1200]"
JUNK_TOC_RE = re.compile(r"\[\d+\s*x\s*\d+\]|\.(jpe?g|png|tiff?|bmp)\b|^trang\s*\(?\d+\)?$", re.IGNORECASE)

CAPTION_PATTERNS = [
    r"^h[iì]nh\s+[\d\.]+",
    r"^b[aả]ng\s+[\d\.]+",
    r"^[aả]nh\s+[\d\.]+",
    r"^figure\s+[\d\.]+",
    r"^table\s+[\d\.]+",
    r"^s[ơo]\s+đ[ồo]\s+[\d\.]+",
]
CAPTION_RE = re.compile("|".join(CAPTION_PATTERNS), re.IGNORECASE)


@dataclass
class ExtractedImage:
    page: int
    index: int
    data: bytes
    ext: str
    caption: str
    bbox: tuple[float, float, float, float]


@dataclass
class ExtractedChapter:
    title: str
    page_start: int
    page_end: int
    text: str
    images: list[ExtractedImage] = field(default_factory=list)
    section: str = ""


@dataclass
class ExtractedDocument:
    metadata: dict
    toc: list[dict]
    chapters: list[ExtractedChapter]
    full_text: str
    images: list[ExtractedImage]
    page_count: int
    ocr_pages: list[int] = field(default_factory=list)  # số trang (từ 1) đã OCR


class PDFExtractor:
    def __init__(
        self,
        min_image_bytes: int = 2048,
        ocr: TesseractOCR | None = None,
        ocr_min_text_chars: int = 30,
        chapter_split: str = "auto",  # auto | toc | content | pages
    ):
        self.min_image_bytes = min_image_bytes
        self.ocr = ocr
        self.ocr_min_text_chars = ocr_min_text_chars
        self.chapter_split = chapter_split

    def extract(self, pdf_bytes: bytes) -> ExtractedDocument:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            return self._extract_doc(doc)

    def _extract_doc(self, doc) -> ExtractedDocument:
        metadata = doc.metadata or {}
        toc_raw = doc.get_toc(simple=True)  # [[level, title, page], ...]

        images: list[ExtractedImage] = []
        page_texts: list[str] = []
        scanned: list[int] = []  # index từ 0

        for pno in range(doc.page_count):
            page = doc[pno]
            text = page.get_text("text")
            page_texts.append(text)
            is_scan = len(text.strip()) < self.ocr_min_text_chars
            if is_scan:
                scanned.append(pno)
            images.extend(self._extract_page_images(page, pno, skip_full_page=is_scan))

        if scanned:
            if self.ocr is None:
                log.warning(
                    "%d/%d trang không có lớp chữ (PDF scan) nhưng OCR đang tắt",
                    len(scanned), doc.page_count,
                )
            else:
                log.info("OCR %d/%d trang scan...", len(scanned), doc.page_count)
                for pno, text in self.ocr.ocr_pages(doc, scanned).items():
                    page_texts[pno] = text

        chapters = self._build_chapters(doc, toc_raw, page_texts, images)
        log.info("Tách được %d chương", len(chapters))

        return ExtractedDocument(
            metadata=metadata,
            toc=[{"level": t[0], "title": t[1], "page": t[2]} for t in toc_raw],
            chapters=chapters,
            full_text="\n".join(page_texts),
            images=images,
            page_count=doc.page_count,
            ocr_pages=[p + 1 for p in scanned] if self.ocr else [],
        )

    # ------------------------------------------------------------------ #
    # Images
    # ------------------------------------------------------------------ #
    def _extract_page_images(
        self, page, pno: int, skip_full_page: bool = False,
    ) -> list[ExtractedImage]:
        results: list[ExtractedImage] = []
        page_dict = page.get_text("dict")
        page_area = max(page.rect.width * page.rect.height, 1.0)
        idx = 0
        for block in page_dict.get("blocks", []):
            if block.get("type") != 1:  # image block
                continue
            data = block.get("image")
            if not data or len(data) < self.min_image_bytes:
                continue
            bbox = tuple(block["bbox"])
            if skip_full_page:
                area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
                if area / page_area >= 0.8:
                    continue  # ảnh scan cả trang, không phải hình minh hoạ
            caption = self._find_caption(page, bbox)
            results.append(ExtractedImage(
                page=pno + 1,
                index=idx,
                data=data,
                ext=block.get("ext", "png"),
                caption=caption,
                bbox=bbox,
            ))
            idx += 1
        return results

    def _find_caption(self, page, img_bbox) -> str:
        x0, y0, x1, y1 = img_bbox
        best_text: str | None = None
        best_score = float("inf")
        for block in page.get_text("blocks"):
            bx0, by0, bx1, by1, text, btype, _ = block[:7]
            if btype != 0:
                continue
            text = text.strip()
            if not text:
                continue
            # horizontal overlap
            if bx1 < x0 - 30 or bx0 > x1 + 30:
                continue
            dist_below = by0 - y1
            dist_above = y0 - by1
            # Một khối nằm trên hoặc dưới ảnh -> đúng một khoảng cách >= 0
            dist = max(dist_below, dist_above)
            if dist < 0 or dist > 90:
                continue
            is_caption = bool(CAPTION_RE.match(text))
            score = dist - (200 if is_caption else 0)
            if score < best_score:
                best_score = score
                best_text = text
        return best_text or ""

    # ------------------------------------------------------------------ #
    # Chapters
    # ------------------------------------------------------------------ #
    @staticmethod
    def _toc_usable(toc, page_count: int) -> bool:
        if not toc:
            return False
        top = [t for t in toc if t[0] == 1] or toc
        junk = sum(1 for t in top if JUNK_TOC_RE.search(t[1].strip()))
        if junk > len(top) / 2:
            return False  # bookmark là tên file ảnh scan
        if page_count > 20 and len(top) >= 0.8 * page_count:
            return False  # mỗi trang một bookmark -> không phải mục lục
        return True

    def _build_chapters(self, doc, toc, page_texts, images):
        mode = self.chapter_split
        if mode in ("auto", "toc") and self._toc_usable(toc, doc.page_count):
            return self._toc_chapters(doc, toc, page_texts, images)
        if mode in ("auto", "content"):
            chapters = self._content_chapters(page_texts, images)
            if chapters:
                return chapters
            log.info("Không nhận ra tiêu đề bài, tách theo số trang")
        return self._fallback_chapters(doc, page_texts, images)

    def _content_chapters(self, page_texts, images):
        result: list[ExtractedChapter] = []
        for sc in split_by_content(page_texts):
            result.append(ExtractedChapter(
                title=sc.title,
                page_start=sc.page_start,
                page_end=sc.page_end,
                text=sc.text,
                images=[img for img in images if sc.page_start <= img.page <= sc.page_end],
                section=sc.section,
            ))
        return result

    def _toc_chapters(self, doc, toc, page_texts, images):
        # Only level 1 entries create chapters
        top_entries = [t for t in toc if t[0] == 1]
        if not top_entries:
            top_entries = toc

        chapters: list[ExtractedChapter] = []
        total_pages = doc.page_count

        for i, (level, title, page_num) in enumerate(top_entries):
            start = max(1, min(page_num, total_pages))
            end = total_pages
            for nxt in top_entries[i + 1:]:
                end = max(start, min(nxt[2] - 1, total_pages))
                break

            text = "\n".join(page_texts[start - 1:end])
            ch_images = [img for img in images if start <= img.page <= end]
            chapters.append(ExtractedChapter(
                title=title.strip(),
                page_start=start,
                page_end=end,
                text=text,
                images=ch_images,
            ))
        return chapters

    def _fallback_chapters(self, doc, page_texts, images):
        # Heuristic: split by largest font in first 50 pages to estimate headings
        # Pragmatic default: one chapter per 15 pages
        chunks: list[ExtractedChapter] = []
        step = 15
        for i in range(0, doc.page_count, step):
            start = i + 1
            end = min(i + step, doc.page_count)
            text = "\n".join(page_texts[i:end])
            ch_images = [img for img in images if start <= img.page <= end]
            title = f"Phần {len(chunks) + 1}"
            chunks.append(ExtractedChapter(
                title=title, page_start=start, page_end=end,
                text=text, images=ch_images,
            ))
        return chunks