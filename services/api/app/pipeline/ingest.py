"""Turn an uploaded file into plain text lines.

Order of preference:
1. Digital PDF -> embedded text layer (pdfplumber). Fast and exact.
2. Scanned PDF or photo -> OCR (Tesseract via pytesseract).
3. Plain text (.txt) -> as is.

Swap step 2 for a managed document-AI provider later (see docs/PHASE0_MODEL_GUIDE.md),
but only after user consent and a data processing agreement.
"""
from __future__ import annotations

import io
import logging

log = logging.getLogger(__name__)


class IngestError(Exception):
    pass


def _pdf_text(data: bytes) -> str:
    import pdfplumber

    parts: list[str] = []
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for page in pdf.pages:
            parts.append(page.extract_text(layout=False) or "")
    return "\n".join(parts)


def _ocr_image_bytes(data: bytes) -> str:
    try:
        import pytesseract
        from PIL import Image, ImageOps
    except ImportError as exc:  # pragma: no cover
        raise IngestError("OCR is not installed on the server (pip install pytesseract pillow).") from exc
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img).convert("L")
    # upscale small phone photos: Tesseract likes ~300 dpi text
    if img.width < 1600:
        ratio = 1600 / img.width
        img = img.resize((int(img.width * ratio), int(img.height * ratio)))
    return pytesseract.image_to_string(img, config="--psm 6")


def _ocr_pdf(data: bytes) -> str:
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(data)
    texts = []
    for i in range(len(pdf)):
        pil = pdf[i].render(scale=300 / 72).to_pil()
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        texts.append(_ocr_image_bytes(buf.getvalue()))
    return "\n".join(texts)


def extract_text(data: bytes, filename: str, content_type: str | None) -> tuple[str, str]:
    """Return (text, method) where method is 'pdf-text', 'ocr' or 'plain'."""
    name = (filename or "").lower()
    ctype = (content_type or "").lower()

    if name.endswith(".pdf") or ctype == "application/pdf" or data[:4] == b"%PDF":
        text = _pdf_text(data)
        if len(text.strip()) >= 40:
            return text, "pdf-text"
        log.info("PDF has no text layer, falling back to OCR")
        return _ocr_pdf(data), "ocr"

    if name.endswith(".txt") or ctype.startswith("text/"):
        return data.decode("utf-8", errors="replace"), "plain"

    if ctype.startswith("image/") or name.endswith((".png", ".jpg", ".jpeg", ".webp", ".heic", ".tif", ".tiff")):
        return _ocr_image_bytes(data), "ocr"

    raise IngestError("Unsupported file type. Upload a PDF, a photo (JPG/PNG) or a .txt file.")
