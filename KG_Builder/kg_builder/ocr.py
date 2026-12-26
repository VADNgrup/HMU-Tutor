"""OCR tiếng Việt cho trang PDF dạng scan, dùng Tesseract (gói ngôn ngữ `vie`).

Cài đặt trên Windows:
  1. Cài Tesseract bản UB Mannheim: https://github.com/UB-Mannheim/tesseract/wiki
     (tick chọn "Vietnamese" ở mục Additional language data khi cài).
  2. Thêm C:\\Program Files\\Tesseract-OCR vào PATH, hoặc đặt TESSERACT_CMD trong .env.
"""
from __future__ import annotations

import logging
import os
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor

log = logging.getLogger(__name__)

WINDOWS_DEFAULT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


class OCRError(RuntimeError):
    pass


class TesseractOCR:
    def __init__(
        self,
        language: str = "vie",
        dpi: int = 300,
        tesseract_cmd: str = "",
        tessdata_dir: str = "",
        psm: int = 4,
        workers: int = 4,
        timeout: int = 180,
    ):
        self.language = language
        self.dpi = dpi
        self.cmd = self._resolve_cmd(tesseract_cmd)
        self.tessdata_dir = tessdata_dir
        self.psm = psm
        self.workers = max(1, workers)
        self.timeout = timeout
        self._checked = False

    # ------------------------------------------------------------------ #
    @staticmethod
    def _resolve_cmd(cmd: str) -> str:
        if cmd:
            return cmd
        found = shutil.which("tesseract")
        if found:
            return found
        for p in WINDOWS_DEFAULT_PATHS:
            if os.path.isfile(p):
                return p
        return "tesseract"

    def _base_args(self) -> list[str]:
        args = [self.cmd]
        if self.tessdata_dir:
            args += ["--tessdata-dir", self.tessdata_dir]
        return args

    def _env(self) -> dict:
        env = dict(os.environ)
        # Mỗi tiến trình 1 luồng: chạy song song nhiều trang nhanh hơn
        env.setdefault("OMP_THREAD_LIMIT", "1")
        return env

    def check(self) -> None:
        """Kiểm tra Tesseract và gói ngôn ngữ, báo lỗi rõ ràng nếu thiếu."""
        if self._checked:
            return
        try:
            r = subprocess.run(
                self._base_args() + ["--list-langs"],
                capture_output=True, timeout=30, env=self._env(),
            )
        except (FileNotFoundError, PermissionError) as exc:
            raise OCRError(
                f"Không tìm thấy Tesseract ('{self.cmd}'). PDF này là bản scan nên cần OCR. "
                "Hãy cài Tesseract (kèm tiếng Việt) và thêm vào PATH hoặc đặt TESSERACT_CMD trong .env."
            ) from exc
        out = (r.stdout + r.stderr).decode("utf-8", "replace")
        langs = {ln.strip() for ln in out.splitlines()}
        missing = [l for l in self.language.split("+") if l not in langs]
        if missing:
            raise OCRError(
                f"Tesseract thiếu gói ngôn ngữ {missing}. Cài lại Tesseract và chọn "
                "'Vietnamese', hoặc tải vie.traineddata vào thư mục tessdata (TESSDATA_DIR)."
            )
        self._checked = True

    # ------------------------------------------------------------------ #
    def ocr_png(self, png: bytes) -> str:
        args = self._base_args() + [
            "stdin", "stdout", "-l", self.language, "--psm", str(self.psm),
        ]
        r = subprocess.run(
            args, input=png, capture_output=True, timeout=self.timeout, env=self._env(),
        )
        if r.returncode != 0:
            raise OCRError(r.stderr.decode("utf-8", "replace").strip())
        return r.stdout.decode("utf-8", "replace")

    def ocr_pages(self, doc, page_numbers: list[int]) -> dict[int, str]:
        """OCR các trang (index từ 0). Render ở luồng chính (PyMuPDF không thread-safe),
        chạy Tesseract song song theo từng lô để giới hạn bộ nhớ."""
        self.check()
        results: dict[int, str] = {}
        batch = self.workers * 2
        total = len(page_numbers)
        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            for i in range(0, total, batch):
                chunk = page_numbers[i:i + batch]
                pngs = {
                    pno: doc[pno].get_pixmap(dpi=self.dpi, colorspace="gray").tobytes("png")
                    for pno in chunk
                }
                futures = {pno: pool.submit(self.ocr_png, png) for pno, png in pngs.items()}
                for pno, fut in futures.items():
                    try:
                        results[pno] = fut.result()
                    except Exception as exc:
                        log.warning("OCR trang %d lỗi: %s", pno + 1, exc)
                        results[pno] = ""
                log.info("OCR %d/%d trang", min(i + batch, total), total)
        return results
