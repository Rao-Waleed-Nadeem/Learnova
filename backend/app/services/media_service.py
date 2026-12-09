"""Local filesystem media storage service for uploaded learning resource files."""

import logging
import mimetypes
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings

logger = logging.getLogger("learnova.services.media")

MEDIA_URI_PREFIX = "media://"
CHUNK_SIZE = 64 * 1024  # 64 KB streaming chunks

ALLOWED_MEDIA_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".md",
    ".txt",
    ".csv",
    ".png",
    ".jpg",
    ".jpeg",
}

INLINE_PREVIEW_MIME_TYPES = {
    "application/pdf",
    "text/plain",
    "text/markdown",
    "text/csv",
    "image/png",
    "image/jpeg",
}

_UUID_PREFIX_PATTERN = re.compile(r"^[0-9a-f]{32}_(.+)$", re.IGNORECASE)


_EXPLICIT_MIME_TYPES: Dict[str, str] = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


class MediaService:
    """Manages secure saving, resolution, and deletion of uploaded lesson files under backend/media."""

    @staticmethod
    def sanitize_filename(filename: Optional[str]) -> str:
        """Strip directory segments and unsafe characters while preserving file extension."""
        raw_name = Path(filename or "resource").name
        p = Path(raw_name)
        ext = p.suffix.lower()
        stem = re.sub(r"[^A-Za-z0-9._-]+", "_", p.stem).strip("._")
        if not stem:
            stem = "resource"
        stem = stem[:120]
        return f"{stem}{ext}"

    @staticmethod
    def extract_original_filename(storage_uri: Optional[str]) -> Optional[str]:
        """Extract the sanitized original filename from a media:// storage URI."""
        if not storage_uri or not storage_uri.startswith(MEDIA_URI_PREFIX):
            return None
        rel = storage_uri[len(MEDIA_URI_PREFIX) :].strip("/")
        if not rel:
            return None
        leaf = Path(rel).name
        match = _UUID_PREFIX_PATTERN.match(leaf)
        return match.group(1) if match else leaf

    @staticmethod
    def guess_mime_type(filename: str) -> str:
        """Determine Content-Type for a filename with explicit defaults for all supported formats."""
        ext = Path(filename).suffix.lower()
        if ext in _EXPLICIT_MIME_TYPES:
            return _EXPLICIT_MIME_TYPES[ext]
        guessed, _ = mimetypes.guess_type(filename)
        return guessed or "application/octet-stream"

    @staticmethod
    def extract_preview_payload(file_path: Path, original_filename: str) -> Dict[str, Any]:
        """Extract safe inline preview content for uploaded resources (including PPTX, DOCX, XLSX, MD, TXT, CSV)."""
        ext = Path(original_filename).suffix.lower()
        if ext == ".pdf":
            return {"preview_type": "pdf", "filename": original_filename, "extension": ext}
        if ext in {".png", ".jpg", ".jpeg"}:
            return {"preview_type": "image", "filename": original_filename, "extension": ext}
        if ext in {".md", ".txt", ".csv"}:
            raw_text = file_path.read_text(encoding="utf-8", errors="replace")[:100_000]
            return {"preview_type": "text", "filename": original_filename, "extension": ext, "text": raw_text}
        if ext == ".pptx":
            slides: List[Dict[str, Any]] = []
            try:
                with zipfile.ZipFile(file_path, "r") as zf:
                    slide_names = [
                        n for n in zf.namelist()
                        if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)
                    ]
                    slide_names.sort(key=lambda n: int(re.search(r"(\d+)\.xml$", n).group(1)))
                    for idx, name in enumerate(slide_names[:100], start=1):
                        root = ET.fromstring(zf.read(name))
                        lines: List[str] = []
                        for p in root.iter():
                            if p.tag.endswith("}p") or p.tag == "p":
                                texts = [t.text for t in p.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text]
                                line = "".join(texts).strip()
                                if line:
                                    lines.append(line)
                        slides.append({"slide_number": idx, "lines": lines})
            except Exception as exc:
                logger.warning("Failed to parse PPTX preview for %s: %s", original_filename, exc)
                return {
                    "preview_type": "unsupported",
                    "filename": original_filename,
                    "extension": ext,
                    "message": "Could not extract slide text from this presentation. Use Download to open it locally.",
                }
            return {"preview_type": "slides", "filename": original_filename, "extension": ext, "slides": slides}
        if ext == ".docx":
            paragraphs: List[str] = []
            try:
                with zipfile.ZipFile(file_path, "r") as zf:
                    if "word/document.xml" in zf.namelist():
                        root = ET.fromstring(zf.read("word/document.xml"))
                        for p in root.iter():
                            if p.tag.endswith("}p") or p.tag == "p":
                                texts = [t.text for t in p.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text]
                                para = "".join(texts).strip()
                                if para:
                                    paragraphs.append(para)
            except Exception as exc:
                logger.warning("Failed to parse DOCX preview for %s: %s", original_filename, exc)
                return {
                    "preview_type": "unsupported",
                    "filename": original_filename,
                    "extension": ext,
                    "message": "Could not extract text from this document. Use Download to open it locally.",
                }
            return {"preview_type": "document", "filename": original_filename, "extension": ext, "paragraphs": paragraphs[:500]}
        if ext == ".xlsx":
            sheets: List[Dict[str, Any]] = []
            try:
                with zipfile.ZipFile(file_path, "r") as zf:
                    shared_strings: List[str] = []
                    if "xl/sharedStrings.xml" in zf.namelist():
                        ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
                        for si in ss_root:
                            texts = [t.text for t in si.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text]
                            shared_strings.append("".join(texts))
                    sheet_names = [
                        n for n in zf.namelist()
                        if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)
                    ]
                    sheet_names.sort(key=lambda n: int(re.search(r"(\d+)\.xml$", n).group(1)))
                    for idx, sname in enumerate(sheet_names[:5], start=1):
                        s_root = ET.fromstring(zf.read(sname))
                        rows: List[List[str]] = []
                        for row_el in s_root.iter():
                            if row_el.tag.endswith("}row") or row_el.tag == "row":
                                row_vals: List[str] = []
                                for cell in row_el:
                                    c_type = cell.attrib.get("t", "")
                                    v_el = next((c for c in cell if c.tag.endswith("}v") or c.tag == "v"), None)
                                    val = v_el.text if v_el is not None and v_el.text is not None else ""
                                    if c_type == "s" and val.isdigit() and int(val) < len(shared_strings):
                                        val = shared_strings[int(val)]
                                    row_vals.append(val)
                                if any(v != "" for v in row_vals):
                                    rows.append(row_vals[:20])
                                if len(rows) >= 50:
                                    break
                        sheets.append({"name": f"Sheet {idx}", "rows": rows})
            except Exception as exc:
                logger.warning("Failed to parse XLSX preview for %s: %s", original_filename, exc)
                return {
                    "preview_type": "unsupported",
                    "filename": original_filename,
                    "extension": ext,
                    "message": "Could not extract spreadsheet preview. Use Download to open it locally.",
                }
            return {"preview_type": "spreadsheet", "filename": original_filename, "extension": ext, "sheets": sheets}

        return {
            "preview_type": "unsupported",
            "filename": original_filename,
            "extension": ext,
            "message": f"Inline preview is not supported for {ext or 'this'} files. Click Download to open it locally.",
        }

    @staticmethod
    def save_uploaded_file(
        file: UploadFile,
        course_id: UUID,
        lesson_id: UUID,
    ) -> Tuple[str, int, str]:
        """Validate, stream-write an uploaded file to backend/media/resources, and return (uri, size, safe_name)."""
        safe_name = MediaService.sanitize_filename(file.filename)
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_MEDIA_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Unsupported file type '{ext or 'unknown'}'. Allowed formats: "
                    f"{', '.join(sorted(ALLOWED_MEDIA_EXTENSIONS))}."
                ),
            )

        media_root = settings.media_root_path.resolve()
        rel_dir = Path("resources") / str(course_id) / str(lesson_id)
        target_dir = (media_root / rel_dir).resolve()
        if not target_dir.is_relative_to(media_root):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid media storage destination.",
            )
        target_dir.mkdir(parents=True, exist_ok=True)

        stored_name = f"{uuid.uuid4().hex}_{safe_name}"
        dest_path = (target_dir / stored_name).resolve()
        if not dest_path.is_relative_to(media_root):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid media file path.",
            )

        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        total_bytes = 0
        try:
            file.file.seek(0)
        except Exception:
            pass

        try:
            with dest_path.open("wb") as out_f:
                while True:
                    chunk = file.file.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise HTTPException(
                            status_code=status.HTTP_413_CONTENT_TOO_LARGE
                            if hasattr(status, "HTTP_413_CONTENT_TOO_LARGE")
                            else status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                            detail=f"File '{safe_name}' exceeds the {settings.MAX_UPLOAD_SIZE_MB} MB upload limit.",
                        )
                    out_f.write(chunk)
        except HTTPException:
            if dest_path.exists():
                dest_path.unlink(missing_ok=True)
            raise
        except Exception as exc:
            if dest_path.exists():
                dest_path.unlink(missing_ok=True)
            logger.exception("Failed saving uploaded resource file %s", safe_name)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to persist uploaded file.",
            ) from exc

        if total_bytes == 0:
            dest_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Uploaded file cannot be empty.",
            )

        storage_uri = f"{MEDIA_URI_PREFIX}resources/{course_id}/{lesson_id}/{stored_name}"
        return storage_uri, total_bytes, safe_name

    @staticmethod
    def resolve_media_path(storage_uri: str) -> Tuple[Path, str]:
        """Resolve a media:// URI safely within media_root and return (path, original_filename)."""
        if not storage_uri or not storage_uri.startswith(MEDIA_URI_PREFIX):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Resource does not reference an uploaded media file.",
            )

        rel_path = storage_uri[len(MEDIA_URI_PREFIX) :].lstrip("/")
        if not rel_path:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid media storage reference.",
            )

        media_root = settings.media_root_path.resolve()
        resolved = (media_root / rel_path).resolve()
        if not resolved.is_relative_to(media_root):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid media path traversal detected.",
            )

        original_filename = MediaService.extract_original_filename(storage_uri) or resolved.name
        return resolved, original_filename

    @staticmethod
    def delete_media_file(storage_uri: Optional[str]) -> None:
        """Delete a stored physical file inside media_root if present."""
        if not storage_uri or not storage_uri.startswith(MEDIA_URI_PREFIX):
            return
        try:
            resolved, _ = MediaService.resolve_media_path(storage_uri)
            if resolved.is_file():
                resolved.unlink(missing_ok=True)
        except Exception as exc:
            logger.warning("Could not delete media file for %s: %s", storage_uri, exc)
