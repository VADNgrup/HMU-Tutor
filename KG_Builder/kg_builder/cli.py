"""CLI chạy thử cục bộ."""
from __future__ import annotations

import json
import logging

import typer

from .config import settings
from .kg_builder import KGBuilder

app = typer.Typer(help="vMEDTAS KG Builder CLI")


@app.command()
def extract_local(
    pdf_path: str,
    doc_title: str = "",
    specialty: str = "",
    out_json: str = "kg_output.json",
):
    """Chạy dry-run trên file PDF cục bộ, xuất JSON (không cần MinIO/Neo4j)."""
    logging.basicConfig(level=logging.INFO)
    with open(pdf_path, "rb") as f:
        pdf_bytes = f.read()

    doc = settings.make_pdf_extractor().extract(pdf_bytes)
    llm = settings.make_llm()
    kg, wikipages, tuples, _assets = KGBuilder(llm).build(
        doc, source_path=pdf_path,
        doc_meta={"title": doc_title, "specialty": specialty, "year": 0},
    )

    payload = {
        "kg": kg.to_json(),
        "wikipages": [w.model_dump() for w in wikipages],
        "image_caption_tuples": [t.model_dump() for t in tuples],
    }
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    typer.echo(f"✔ Đã xuất {out_json}")
    typer.echo(f"  nodes: {len(kg.nodes)}, edges: {len(kg.edges)}, "
               f"wikipages: {len(wikipages)}, images: {len(tuples)}")


@app.command()
def check_llm():
    """Kiểm tra kết nối LLM (Ollama) và gửi thử một câu hỏi."""
    llm = settings.make_llm()
    if llm is None:
        typer.echo("LLM đang tắt (LLM_ENABLED=false hoặc thiếu LLM_API_KEY với provider openai)")
        raise typer.Exit(1)
    typer.echo(f"Provider: {llm.provider}, URL: {llm.base_url}, model: {llm.model}")
    data = llm._chat_json('Trả về JSON {"ok": true, "benh": "tên một bệnh tim mạch"}')
    typer.echo(f"✔ LLM trả lời: {data}")


class _BuildError(Exception):
    """Lỗi khi build một file (đã có thông báo dễ đọc)."""


def _build_one(pipeline, path, doc_id: str, key: str, meta: dict, upload_pdf: bool):
    """Chạy pipeline cho một file PDF. Ném _BuildError nếu lỗi."""
    from .llm_extractor import LLMError
    from .ocr import OCRError

    pdf_bytes = path.read_bytes()
    if upload_pdf:
        try:
            pipeline.minio.ensure_bucket()
            pipeline.minio.put_object(key, pdf_bytes, "application/pdf")
        except Exception as exc:
            raise _BuildError(
                f"Lỗi MinIO ({settings.minio_endpoint}): {type(exc).__name__}: {exc}"
            ) from exc
        typer.echo(f"✔ Đã tải PDF lên MinIO: {settings.minio_bucket}/{key}")

    try:
        return pipeline.process(key, dict(meta, id=doc_id), pdf_bytes=pdf_bytes)
    except OCRError as exc:
        raise _BuildError(f"Lỗi OCR: {exc}") from exc
    except LLMError as exc:
        raise _BuildError(f"Lỗi LLM: {exc}") from exc
    except Exception as exc:
        raise _BuildError(f"Pipeline lỗi: {type(exc).__name__}: {exc}") from exc


def _print_result(result, key: str, seconds: float) -> None:
    nodes = result.kg["nodes"]
    count = lambda label: sum(1 for n in nodes if n["label"] == label)
    typer.echo("✔ Hoàn tất pipeline")
    typer.echo(f"  doc_id:         {result.doc_id}")
    typer.echo(f"  MinIO key:      {settings.minio_bucket}/{key}")
    typer.echo(f"  Chương:         {count('Chapter')}")
    typer.echo(f"  MedicalConcept: {count('MedicalConcept')}")
    typer.echo(f"  Wikipage:       {len(result.wikipages)}")
    typer.echo(f"  Ảnh:            {len(result.image_tuples)}")
    typer.echo(f"  Tổng node/cạnh: {len(nodes)}/{len(result.kg['edges'])}")
    typer.echo(f"  Neo4j database: {settings.neo4j_database}")
    typer.echo(f"  Thời gian:      {seconds:.1f}s")


def _write_json(result, out_path) -> None:
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(result.model_dump(), f, ensure_ascii=False, indent=2)
    typer.echo(f"✔ Đã ghi kết quả ra {out_path}")


@app.command()
def build(
    pdf_path: str = typer.Argument(..., help="File PDF hoặc thư mục chứa các file PDF"),
    doc_id: str = typer.Option("", help="Chỉ dùng khi build một file"),
    title: str = typer.Option("", help="Chỉ dùng khi build một file"),
    specialty: str = "",
    year: int = 0,
    minio_key: str = typer.Option("", help="Chỉ dùng khi build một file"),
    out_json: str = typer.Option(
        "", help="Một file: đường dẫn .json. Thư mục: thư mục ghi <doc_id>.json"),
    upload_pdf: bool = True,
    recursive: bool = typer.Option(False, help="Thư mục: tìm PDF cả trong thư mục con"),
    skip_existing: bool = typer.Option(
        True, help="Thư mục: bỏ qua file đã có Document trong Neo4j"),
):
    """Chạy toàn bộ pipeline cho một file PDF hoặc mọi PDF trong một thư mục:
    tải PDF lên MinIO → OCR → LLM → MinIO → Neo4j. Không cần chạy API."""
    import time
    from pathlib import Path
    from slugify import slugify

    from .llm_extractor import LLMError
    from .pipeline import KGPipeline

    logging.basicConfig(level=logging.INFO)
    path = Path(pdf_path)

    if path.is_dir():
        pattern = "**/*" if recursive else "*"
        files = sorted(p for p in path.glob(pattern)
                       if p.is_file() and p.suffix.lower() == ".pdf")
        if not files:
            typer.echo(f"✘ Không có file PDF nào trong thư mục: {pdf_path}", err=True)
            raise typer.Exit(1)
        if doc_id or minio_key or title:
            typer.echo("⚠ Bỏ qua --doc-id/--minio-key/--title khi build cả thư mục "
                       "(mỗi file dùng tên file làm doc_id).")
        # doc_id trùng nhau (vd. a.pdf và A.PDF, hay thư mục con) sẽ ghi đè lẫn nhau
        ids: dict[str, Path] = {}
        for p in files:
            stem = p.relative_to(path).with_suffix("").as_posix()
            ids.setdefault(slugify(stem, separator="_"), p)
        if len(ids) < len(files):
            typer.echo("⚠ Có file trùng doc_id sau khi chuẩn hoá tên; chỉ build file đầu tiên.")
    elif path.is_file():
        ids = {doc_id or slugify(path.stem, separator="_"): path}
    else:
        typer.echo(f"✘ Không tìm thấy file hoặc thư mục: {pdf_path}", err=True)
        raise typer.Exit(1)

    is_dir = path.is_dir()
    out_dir = None
    if is_dir and out_json:
        out_dir = Path(out_json)
        out_dir.mkdir(parents=True, exist_ok=True)

    try:
        pipeline = KGPipeline(settings)  # make_llm() đã tự kiểm tra Ollama
    except LLMError as exc:
        typer.echo(f"✘ Lỗi LLM: {exc}", err=True)
        raise typer.Exit(1)
    except Exception as exc:
        typer.echo(f"✘ Không khởi tạo được pipeline: {type(exc).__name__}: {exc}", err=True)
        raise typer.Exit(1)

    meta = {"title": None if is_dir else (title or None),
            "specialty": specialty or None, "year": year or None}
    done, skipped, failed = [], [], []
    t_all = time.time()
    try:
        total = len(ids)
        for i, (did, p) in enumerate(ids.items(), 1):
            if is_dir:
                typer.echo(f"\n=== [{i}/{total}] {p.name} → {did} ===")
                if skip_existing:
                    try:
                        exists = pipeline.neo4j.document_exists(did)
                    except Exception as exc:
                        typer.echo(f"✘ Lỗi Neo4j: {type(exc).__name__}: {exc}", err=True)
                        raise typer.Exit(1)
                    if exists:
                        typer.echo("↷ Đã có trong Neo4j, bỏ qua (dùng --no-skip-existing để build lại)")
                        skipped.append(p.name)
                        continue
            key = (minio_key if not is_dir and minio_key
                   else f"{settings.source_prefix}/{did}.pdf")
            t0 = time.time()
            try:
                result = _build_one(pipeline, p, did, key, meta, upload_pdf)
            except _BuildError as exc:
                typer.echo(f"✘ {p.name}: {exc}", err=True)
                if not is_dir:
                    raise typer.Exit(1)
                failed.append((p.name, str(exc)))
                continue
            _print_result(result, key, time.time() - t0)
            done.append(p.name)
            if out_dir is not None:
                _write_json(result, out_dir / f"{did}.json")
            elif out_json:
                _write_json(result, out_json)
    finally:
        pipeline.neo4j.close()

    if is_dir:
        typer.echo(f"\n=== Tổng kết: {len(done)} thành công, {len(skipped)} bỏ qua, "
                   f"{len(failed)} lỗi, {time.time() - t_all:.1f}s ===")
        for name, err in failed:
            typer.echo(f"  ✘ {name}: {err}")
        if failed:
            raise typer.Exit(1)


@app.command()
def rag_index(
    doc_id: str = typer.Option("", help="Chỉ index một tài liệu (mặc định: tất cả)"),
    force: bool = typer.Option(False, help="Embedding lại kể cả nguồn chưa thay đổi"),
    recreate_index: bool = typer.Option(False, help="Xoá và tạo lại vector index (khi đổi model embedding)"),
):
    """Chia chunk + embedding nội dung Wikipage/Chapter đã build vào Neo4j (vector index)."""
    import time
    from .llm_extractor import LLMError

    logging.basicConfig(level=logging.INFO)
    rag = settings.make_rag()
    t0 = time.time()
    try:
        stats = rag.index(doc_id=doc_id or None, force=force, recreate_index=recreate_index)
    except LLMError as exc:
        typer.echo(f"✘ {exc}", err=True)
        raise typer.Exit(1)
    except Exception as exc:
        typer.echo(f"✘ Index lỗi: {type(exc).__name__}: {exc}", err=True)
        raise typer.Exit(1)
    finally:
        rag.close()
    typer.echo("✔ Hoàn tất index RAG")
    for k, v in stats.items():
        typer.echo(f"  {k:12s} {v}")
    typer.echo(f"  {'time':12s} {time.time() - t0:.1f}s")


@app.command()
def rag_stats():
    """Xem số Chunk đã index và trạng thái các index."""
    rag = settings.make_rag()
    try:
        st = rag.stats()
    finally:
        rag.close()
    if not st["chunks"]:
        typer.echo("Chưa có Chunk nào. Chạy: python -m kg_builder.cli rag-index")
    for r in st["chunks"]:
        typer.echo(f"  {r['doc_id']:40s} {r['source_type']:9s} {r['chunks']:6d} chunk  {r['models']}")
    for i in st["indexes"]:
        typer.echo(f"  index {i['name']:16s} {i['type']:9s} {i['state']}")


@app.command()
def ask(
    question: str,
    doc_id: str = typer.Option("", help="Chỉ tìm trong một tài liệu"),
    top_k: int = typer.Option(0, help="Số đoạn đưa vào ngữ cảnh (mặc định RAG_TOP_K)"),
    no_graph: bool = typer.Option(False, help="Không mở rộng qua knowledge graph"),
    retrieve_only: bool = typer.Option(False, help="Chỉ in các đoạn tìm được, không gọi LLM"),
    as_json: bool = typer.Option(False, "--json", help="In kết quả dạng JSON"),
):
    """Hỏi đáp trên dữ liệu đã build (GraphRAG), có trích nguồn."""
    from .llm_extractor import LLMError

    rag = settings.make_rag()
    try:
        if retrieve_only:
            ret = rag.retrieve(question, top_k=top_k or None, doc_id=doc_id or None, use_graph=not no_graph)
            out = {"question": question,
                   "sources": [dict(c.to_dict(), ref=i) for i, c in enumerate(ret.chunks, 1)],
                   "graph_facts": [f.to_dict() for f in ret.facts], "concepts": ret.concepts}
        else:
            out = rag.ask(question, top_k=top_k or None, doc_id=doc_id or None, use_graph=not no_graph)
    except LLMError as exc:
        typer.echo(f"✘ {exc}", err=True)
        raise typer.Exit(1)
    finally:
        rag.close()

    if as_json:
        typer.echo(json.dumps(out, ensure_ascii=False, indent=2))
        return
    if "answer" in out:
        typer.echo(out["answer"])
        typer.echo("")
    typer.echo("Nguồn:")
    for s in out["sources"]:
        mark = "*" if s.get("cited") else " "
        typer.echo(f" {mark}[{s['ref']}] {s['citation']}  (score {s['score']})")
        if retrieve_only:
            typer.echo("      " + " ".join(s["text"][:300].split()))
    if out["graph_facts"]:
        typer.echo("Quan hệ trong graph:")
        for f in out["graph_facts"][:10]:
            typer.echo(f"   ({f['source']}) -[{f['relation']}]-> ({f['target']})")


@app.command()
def serve(host: str = "0.0.0.0", port: int = 8000, reload: bool = False):
    """Chạy API FastAPI."""
    import uvicorn
    uvicorn.run("kg_builder.api:app", host=host, port=port, reload=reload)


if __name__ == "__main__":
    app()