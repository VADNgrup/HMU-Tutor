import io
import json
import re
from typing import List, Dict, Any, Tuple


def convert_pdf_to_markdown_and_images(pdf_bytes: bytes, doc_id: str) -> Tuple[str, List[Dict[str, Any]]]:
    import pymupdf
    import pymupdf4llm

    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    extracted_images: List[Dict[str, Any]] = []

    try:
        md_text = pymupdf4llm.to_markdown(doc, page_chunks=False) or ""

        for page_idx in range(len(doc)):
            page = doc[page_idx]
            page_num = page_idx + 1
            image_list = page.get_images(full=True)
            for img_idx, img_info in enumerate(image_list):
                xref = img_info[0]
                base_image = doc.extract_image(xref)
                if not base_image:
                    continue
                img_bytes = base_image.get("image")
                img_ext = base_image.get("ext", "png")
                width = base_image.get("width", 0)
                height = base_image.get("height", 0)

                if not img_bytes or len(img_bytes) < 3072 or width < 100 or height < 100:
                    continue

                img_filename = f"img_p{page_num}_{img_idx + 1}.{img_ext}"
                minio_rel_path = f"documents/{doc_id}/images/{img_filename}"
                public_url = f"/api/v1/documents/{doc_id}/images/{img_filename}"
                extracted_images.append({
                    "filename": img_filename,
                    "page_number": page_num,
                    "minio_path": minio_rel_path,
                    "url": public_url,
                    "image_bytes": img_bytes,
                    "mime_type": f"image/{img_ext}",
                    "caption": f"Hình ảnh lâm sàng tại trang {page_num}",
                    "width": width,
                    "height": height,
                })

        return md_text, extracted_images
    finally:
        doc.close()


def convert_document_to_markdown_and_images(
    file_bytes: bytes, filename: str, content_type: str, doc_id: str
) -> Tuple[str, List[Dict[str, Any]]]:
    lower_name = filename.lower()
    if lower_name.endswith(".pdf") or content_type == "application/pdf":
        return convert_pdf_to_markdown_and_images(file_bytes, doc_id)

    if lower_name.endswith((".md", ".txt")) or content_type in {"text/markdown", "text/plain"}:
        return file_bytes.decode("utf-8", errors="replace"), []

    raise ValueError(f"Định dạng tệp chưa được hỗ trợ chuyển đổi tự động: {filename}")


def chunk_markdown(
    markdown_text: str,
    doc_id: str,
    extracted_images: List[Dict[str, Any]] = None,
    max_chars: int = 1500,
    overlap_chars: int = 150,
) -> List[Dict[str, Any]]:
    if not markdown_text or not markdown_text.strip():
        return []

    lines = markdown_text.splitlines()
    chunks = []
    current_header = "Mở đầu"
    current_lines = []
    current_len = 0
    current_page = 1

    header_regex = re.compile(r"^(#{1,6})\s+(.*)$")
    page_regex = re.compile(r"<!--\s*page\s*(\d+)\s*-->", re.IGNORECASE)

    images_by_page: Dict[int, List[Dict[str, Any]]] = {}
    assigned_images = set()

    if extracted_images:
        for img in extracted_images:
            p = img.get("page_number", 1)
            images_by_page.setdefault(p, []).append({
                "url": img["url"],
                "filename": img["filename"],
                "caption": img.get("caption", f"Hình ảnh trang {p}"),
            })

    def make_chunk(lines_list: List[str], header: str, page_num: int):
        text = "\n".join(lines_list).strip()
        if not text:
            return None

        candidate_imgs = images_by_page.get(page_num, [])
        unassigned_imgs = [img for img in candidate_imgs if img["filename"] not in assigned_images]
        chunk_imgs = unassigned_imgs if unassigned_imgs else candidate_imgs
        for img in chunk_imgs:
            assigned_images.add(img["filename"])

        return {
            "chunk_id": f"{doc_id}_c{len(chunks) + 1}",
            "document_id": doc_id,
            "chunk_index": len(chunks),
            "header": header,
            "page_number": page_num,
            "content": text,
            "char_count": len(text),
            "images": chunk_imgs,
        }

    def compute_overlap_lines(lines_list: List[str], target_overlap: int) -> List[str]:
        if not lines_list or target_overlap <= 0:
            return []
        ov_lines = []
        ov_len = 0
        for l in reversed(lines_list):
            if not l.strip() or header_regex.match(l.strip()):
                continue
            ov_lines.insert(0, l)
            ov_len += len(l) + 1
            if ov_len >= target_overlap:
                break
        return ov_lines

    for line in lines:
        page_match = page_regex.search(line)
        if page_match:
            try:
                current_page = int(page_match.group(1))
            except Exception:
                pass

        match = header_regex.match(line.strip())
        if match:
            new_header = match.group(2).strip()
            if current_lines:
                c = make_chunk(current_lines, current_header, current_page)
                if c:
                    chunks.append(c)
                current_lines = []
                current_len = 0
            current_header = new_header
            current_lines.append(line)
            current_len += len(line) + 1
            continue

        line_len = len(line) + 1
        if current_len + line_len > max_chars and current_lines:
            c = make_chunk(current_lines, current_header, current_page)
            if c:
                chunks.append(c)

            ov_lines = compute_overlap_lines(current_lines, overlap_chars)
            current_lines = ov_lines + ([line] if line.strip() else [])
            current_len = sum(len(l) + 1 for l in current_lines)
        else:
            current_lines.append(line)
            current_len += line_len

    if current_lines:
        c = make_chunk(current_lines, current_header, current_page)
        if c:
            chunks.append(c)

    return chunks


def chunks_to_jsonl_bytes(chunks: List[Dict[str, Any]]) -> bytes:
    content_str = "\n".join(json.dumps(chunk, ensure_ascii=False) for chunk in chunks)
    return content_str.encode("utf-8")
