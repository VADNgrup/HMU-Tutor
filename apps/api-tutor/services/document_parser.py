import io
import json
import re
from typing import List, Dict, Any


def convert_pdf_to_markdown(pdf_bytes: bytes) -> str:
    import pymupdf
    import pymupdf4llm

    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        md_text = pymupdf4llm.to_markdown(doc)
        return md_text or ""
    finally:
        doc.close()


def convert_document_to_markdown(file_bytes: bytes, filename: str, content_type: str) -> str:
    lower_name = filename.lower()
    if lower_name.endswith(".pdf") or content_type == "application/pdf":
        return convert_pdf_to_markdown(file_bytes)
    
    if lower_name.endswith((".md", ".txt")) or content_type in {"text/markdown", "text/plain"}:
        return file_bytes.decode("utf-8", errors="replace")

    raise ValueError(f"Định dạng tệp chưa được hỗ trợ chuyển đổi tự động: {filename}")


def chunk_markdown(markdown_text: str, doc_id: str, max_chars: int = 1500) -> List[Dict[str, Any]]:
    if not markdown_text or not markdown_text.strip():
        return []

    lines = markdown_text.splitlines()
    chunks = []
    current_header = "Mở đầu"
    current_lines = []
    current_len = 0

    header_regex = re.compile(r"^(#{1,6})\s+(.*)$")

    for line in lines:
        match = header_regex.match(line.strip())
        if match:
            new_header = match.group(2).strip()
            if current_lines:
                chunk_text = "\n".join(current_lines).strip()
                if chunk_text:
                    chunks.append({
                        "chunk_id": f"{doc_id}_c{len(chunks) + 1}",
                        "document_id": doc_id,
                        "chunk_index": len(chunks),
                        "header": current_header,
                        "content": chunk_text,
                        "char_count": len(chunk_text),
                    })
                current_lines = []
                current_len = 0
            current_header = new_header
            current_lines.append(line)
            current_len += len(line) + 1
            continue

        line_len = len(line) + 1
        if current_len + line_len > max_chars and current_lines:
            chunk_text = "\n".join(current_lines).strip()
            if chunk_text:
                chunks.append({
                    "chunk_id": f"{doc_id}_c{len(chunks) + 1}",
                    "document_id": doc_id,
                    "chunk_index": len(chunks),
                    "header": current_header,
                    "content": chunk_text,
                    "char_count": len(chunk_text),
                })
            current_lines = [line] if line.strip() else []
            current_len = line_len if line.strip() else 0
        else:
            current_lines.append(line)
            current_len += line_len

    if current_lines:
        chunk_text = "\n".join(current_lines).strip()
        if chunk_text:
            chunks.append({
                "chunk_id": f"{doc_id}_c{len(chunks) + 1}",
                "document_id": doc_id,
                "chunk_index": len(chunks),
                "header": current_header,
                "content": chunk_text,
                "char_count": len(chunk_text),
            })

    return chunks


def chunks_to_jsonl_bytes(chunks: List[Dict[str, Any]]) -> bytes:
    content_str = "\n".join(json.dumps(chunk, ensure_ascii=False) for chunk in chunks)
    return content_str.encode("utf-8")
