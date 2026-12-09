"""Curriculum domain service handling Topic, Lesson, and Resource management."""

from pathlib import Path
from typing import List, Optional, Tuple
from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.course import Course
from app.models.course_teacher import CourseTeacher
from app.models.enrollment import Enrollment
from app.models.lesson import Lesson
from app.models.resource import LearningResource
from app.models.topic import Topic
from app.models.topic_prerequisite import TopicPrerequisite
from app.models.user import User
from app.schemas.curriculum import (
    LessonCreateRequest,
    LessonResponse,
    LessonUpdateRequest,
    ResourceCreateRequest,
    ResourceResponse,
    ResourceUpdateRequest,
    TopicCreateRequest,
    TopicResponse,
    TopicUpdateRequest,
)
from app.services.media_service import MEDIA_URI_PREFIX, MediaService


class CurriculumService:
    """Domain service managing Topic, Lesson, and Resource persistence operations."""

    # =========================================================================
    # Topic Operations
    # =========================================================================

    @staticmethod
    def create_topic(db: Session, course_id: UUID, data: TopicCreateRequest) -> TopicResponse:
        """Create a new topic within a course."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        # Determine next order if default
        order = data.order
        if order == 0:
            max_order = db.scalar(
                select(func.max(Topic.order)).where(Topic.course_id == course_id)
            )
            order = (max_order + 1) if max_order is not None else 0

        topic = Topic(
            course_id=course_id,
            title=data.title,
            description=data.description,
            order=order,
            mastery_threshold=data.mastery_threshold,
        )
        db.add(topic)
        db.commit()
        db.refresh(topic)

        return TopicResponse(
            id=topic.id,
            course_id=topic.course_id,
            title=topic.title,
            description=topic.description,
            order=topic.order,
            mastery_threshold=topic.mastery_threshold,
            prerequisite_topic_ids=[],
            lessons=[],
            created_at=topic.created_at,
            updated_at=topic.updated_at,
        )

    @staticmethod
    def update_topic(db: Session, topic_id: UUID, data: TopicUpdateRequest) -> TopicResponse:
        """Update topic metadata and threshold."""
        topic = db.get(Topic, topic_id)
        if not topic:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found")

        if data.title is not None:
            topic.title = data.title
        if data.description is not None:
            topic.description = data.description
        if data.order is not None:
            topic.order = data.order
        if data.mastery_threshold is not None:
            topic.mastery_threshold = data.mastery_threshold

        db.commit()
        db.refresh(topic)

        prereq_ids = (
            db.execute(
                select(TopicPrerequisite.prerequisite_topic_id).where(
                    TopicPrerequisite.topic_id == topic.id
                )
            )
            .scalars()
            .all()
        )

        return TopicResponse(
            id=topic.id,
            course_id=topic.course_id,
            title=topic.title,
            description=topic.description,
            order=topic.order,
            mastery_threshold=topic.mastery_threshold,
            prerequisite_topic_ids=list(prereq_ids),
            lessons=[],
            created_at=topic.created_at,
            updated_at=topic.updated_at,
        )

    @staticmethod
    def delete_topic(db: Session, topic_id: UUID) -> None:
        """Delete a topic and cascade remove its lessons and prerequisite edges."""
        topic = db.get(Topic, topic_id)
        if not topic:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found")

        db.delete(topic)
        db.commit()

    # =========================================================================
    # Lesson Operations
    # =========================================================================

    @staticmethod
    def create_lesson(db: Session, topic_id: UUID, data: LessonCreateRequest) -> LessonResponse:
        """Create a new lesson within a topic."""
        topic = db.get(Topic, topic_id)
        if not topic:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found")

        order = data.order
        if order == 0:
            max_order = db.scalar(
                select(func.max(Lesson.order)).where(Lesson.topic_id == topic_id)
            )
            order = (max_order + 1) if max_order is not None else 0

        lesson = Lesson(
            topic_id=topic_id,
            title=data.title,
            description=data.description,
            order=order,
        )
        db.add(lesson)
        db.commit()
        db.refresh(lesson)

        return LessonResponse(
            id=lesson.id,
            topic_id=lesson.topic_id,
            course_id=topic.course_id,
            title=lesson.title,
            description=lesson.description,
            order=lesson.order,
            resources=[],
            created_at=lesson.created_at,
            updated_at=lesson.updated_at,
        )

    @staticmethod
    def get_lesson(db: Session, lesson_id: UUID, current_user: Optional[User] = None) -> LessonResponse:
        """Fetch lesson details along with associated resources."""
        lesson = db.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found")

        topic = db.get(Topic, lesson.topic_id)
        course_id = topic.course_id if topic else None

        resources = (
            db.execute(
                select(LearningResource)
                .where(LearningResource.lesson_id == lesson.id)
                .order_by(LearningResource.created_at)
            )
            .scalars()
            .all()
        )

        res_list = [
            CurriculumService.build_resource_response(r, course_id)
            for r in resources
        ]

        return LessonResponse(
            id=lesson.id,
            topic_id=lesson.topic_id,
            course_id=course_id,
            title=lesson.title,
            description=lesson.description,
            order=lesson.order,
            resources=res_list,
            created_at=lesson.created_at,
            updated_at=lesson.updated_at,
        )

    @staticmethod
    def update_lesson(db: Session, lesson_id: UUID, data: LessonUpdateRequest) -> LessonResponse:
        """Update lesson title, description, or order."""
        lesson = db.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found")

        topic = db.get(Topic, lesson.topic_id)
        course_id = topic.course_id if topic else None

        if data.title is not None:
            lesson.title = data.title
        if data.description is not None:
            lesson.description = data.description
        if data.order is not None:
            lesson.order = data.order

        db.commit()
        db.refresh(lesson)

        return LessonResponse(
            id=lesson.id,
            topic_id=lesson.topic_id,
            course_id=course_id,
            title=lesson.title,
            description=lesson.description,
            order=lesson.order,
            resources=[],
            created_at=lesson.created_at,
            updated_at=lesson.updated_at,
        )

    @staticmethod
    def delete_lesson(db: Session, lesson_id: UUID) -> None:
        """Delete a lesson and cascade remove its resources and uploaded media files."""
        lesson = db.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found")

        media_uris = [
            r.content_or_url
            for r in db.execute(
                select(LearningResource).where(LearningResource.lesson_id == lesson_id)
            )
            .scalars()
            .all()
            if r.content_or_url and r.content_or_url.startswith(MEDIA_URI_PREFIX)
        ]

        db.delete(lesson)
        db.commit()

        for uri in media_uris:
            MediaService.delete_media_file(uri)

    # =========================================================================
    # Resource Operations
    # =========================================================================

    @staticmethod
    def build_resource_response(r: LearningResource, course_id: Optional[UUID]) -> ResourceResponse:
        """Build API response for a learning resource with upload/download metadata."""
        is_uploaded = bool(r.content_or_url and r.content_or_url.startswith(MEDIA_URI_PREFIX))
        original_filename = MediaService.extract_original_filename(r.content_or_url) if is_uploaded else None
        download_url = f"/api/v1/resources/{r.id}/download" if is_uploaded else None
        return ResourceResponse(
            id=r.id,
            lesson_id=r.lesson_id,
            course_id=course_id,
            title=r.title,
            type=r.type,
            content_or_url=r.content_or_url,
            file_size_bytes=r.file_size_bytes,
            is_uploaded_file=is_uploaded,
            original_filename=original_filename,
            download_url=download_url,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )

    @staticmethod
    def create_resource(db: Session, lesson_id: UUID, data: ResourceCreateRequest) -> ResourceResponse:
        """Add a learning resource to a lesson."""
        lesson = db.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found")

        topic = db.get(Topic, lesson.topic_id)
        course_id = topic.course_id if topic else None

        resource = LearningResource(
            lesson_id=lesson_id,
            title=data.title,
            type=data.type,
            content_or_url=data.content_or_url,
            file_size_bytes=data.file_size_bytes,
        )
        db.add(resource)
        db.commit()
        db.refresh(resource)

        return CurriculumService.build_resource_response(resource, course_id)

    @staticmethod
    def upload_resource_file(
        db: Session,
        lesson_id: UUID,
        file: UploadFile,
        title: Optional[str] = None,
    ) -> ResourceResponse:
        """Save an uploaded file into backend/media/ and persist the LearningResource record."""
        lesson = db.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found")

        topic = db.get(Topic, lesson.topic_id)
        if not topic:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found")

        storage_uri, size_bytes, safe_name = MediaService.save_uploaded_file(
            file=file,
            course_id=topic.course_id,
            lesson_id=lesson_id,
        )
        clean_title = title.strip() if title and title.strip() else Path(safe_name).stem
        ext = Path(safe_name).suffix.lower()
        resource_type = "markdown" if ext == ".md" else "document"

        resource = LearningResource(
            lesson_id=lesson_id,
            title=clean_title[:255],
            type=resource_type,
            content_or_url=storage_uri,
            file_size_bytes=size_bytes,
        )
        try:
            db.add(resource)
            db.commit()
            db.refresh(resource)
        except Exception:
            db.rollback()
            MediaService.delete_media_file(storage_uri)
            raise

        return CurriculumService.build_resource_response(resource, topic.course_id)

    @staticmethod
    def get_resource_for_download(
        db: Session,
        resource_id: UUID,
        current_user: User,
    ) -> Tuple[Path, str, str]:
        """Authorize caller and resolve the physical file path, filename, and MIME type for download."""
        resource = db.get(LearningResource, resource_id)
        if not resource:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found")

        lesson = db.get(Lesson, resource.lesson_id)
        topic = db.get(Topic, lesson.topic_id) if lesson else None
        course = db.get(Course, topic.course_id) if topic else None
        if not lesson or not topic or not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course context for resource not found")

        if not resource.content_or_url or not resource.content_or_url.startswith(MEDIA_URI_PREFIX):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Resource is not an uploaded file.",
            )

        user_role = current_user.role.name if current_user.role else ""
        if user_role == "administrator":
            pass
        elif user_role == "teacher":
            is_assigned = (
                course.creator_id == current_user.id
                or db.execute(
                    select(CourseTeacher).where(
                        CourseTeacher.course_id == course.id,
                        CourseTeacher.teacher_id == current_user.id,
                    )
                ).first()
                is not None
            )
            if not is_assigned:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not authorized to download resources for this course.",
                )
        elif user_role == "student":
            if course.status != "published":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Course is not published.",
                )
            enrollment = db.execute(
                select(Enrollment).where(
                    Enrollment.course_id == course.id,
                    Enrollment.student_id == current_user.id,
                    Enrollment.status.in_(("active", "completed")),
                )
            ).scalar_one_or_none()
            if not enrollment:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Must be enrolled in the course to download lesson resources.",
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions to access learning resource.",
            )

        file_path, original_filename = MediaService.resolve_media_path(resource.content_or_url)
        if not file_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Uploaded resource file could not be found on server.",
            )

        mime_type = MediaService.guess_mime_type(original_filename)
        return file_path, original_filename, mime_type

    @staticmethod
    def update_resource(db: Session, resource_id: UUID, data: ResourceUpdateRequest) -> ResourceResponse:
        """Update an existing resource."""
        resource = db.get(LearningResource, resource_id)
        if not resource:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found")

        lesson = db.get(Lesson, resource.lesson_id)
        topic = db.get(Topic, lesson.topic_id) if lesson else None
        course_id = topic.course_id if topic else None

        if data.title is not None:
            resource.title = data.title
        if data.type is not None:
            resource.type = data.type
        if data.content_or_url is not None:
            resource.content_or_url = data.content_or_url
        if data.file_size_bytes is not None:
            resource.file_size_bytes = data.file_size_bytes

        db.commit()
        db.refresh(resource)

        return CurriculumService.build_resource_response(resource, course_id)

    @staticmethod
    def delete_resource(db: Session, resource_id: UUID) -> None:
        """Delete a resource and any associated uploaded file."""
        resource = db.get(LearningResource, resource_id)
        if not resource:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found")

        media_uri = resource.content_or_url
        db.delete(resource)
        db.commit()

        MediaService.delete_media_file(media_uri)
