"""Local filesystem media storage service for uploaded learning resource files."""

import logging
import mimetypes
import re
import uuid
from pathlib import Path
from typing import Optional, Tuple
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
        """Determine Content-Type for a filename with explicit defaults for Markdown and PDF."""
        ext = Path(filename).suffix.lower()
        if ext == ".md":
            return "text/markdown; charset=utf-8"
        if ext == ".pdf":
            return "application/pdf"
        if ext == ".txt":
            return "text/plain; charset=utf-8"
        if ext == ".csv":
            return "text/csv; charset=utf-8"
        guessed, _ = mimetypes.guess_type(filename)
        return guessed or "application/octet-stream"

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
