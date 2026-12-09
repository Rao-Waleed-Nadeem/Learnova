"""Course management domain service handling catalog discovery, CRUD, and publication gates."""

from typing import List, Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.course import Course
from app.models.course_teacher import CourseTeacher
from app.models.enrollment import Enrollment
from app.models.lesson import Lesson
from app.models.resource import LearningResource
from app.models.security_audit_event import SecurityAuditEvent
from app.models.topic import Topic
from app.models.topic_prerequisite import TopicPrerequisite
from app.models.user import User
from app.schemas.curriculum import (
    CourseCreateRequest,
    CourseDetailResponse,
    CourseResponse,
    CourseUpdateRequest,
    LessonResponse,
    ResourceResponse,
    TopicResponse,
)
from app.services.audit_service import log_audit_event
from app.services.dag_service import DAGService


class CourseService:
    """Domain service managing course discovery, authorization scoping, and publication gates."""

    @staticmethod
    def _resolve_creator_name(course: Course) -> Optional[str]:
        """Resolve course creator display name, falling back to first assigned teacher if creator is unset."""
        if course.creator and course.creator.full_name:
            return course.creator.full_name
        for assignment in course.teacher_assignments or []:
            if assignment.teacher and assignment.teacher.full_name:
                return assignment.teacher.full_name
        return None

    @staticmethod
    def list_courses(
        db: Session,
        current_user: Optional[User] = None,
        skip: int = 0,
        limit: int = 50,
        scope: Optional[str] = None,
    ) -> List[CourseResponse]:
        """List courses according to the caller's role, authorization boundaries, and optional scope."""
        stmt = select(Course).options(
            joinedload(Course.creator),
            selectinload(Course.teacher_assignments).joinedload(CourseTeacher.teacher),
        )

        if scope == "catalog" or current_user is None or current_user.role.name == "student":
            # Public / student catalog exploration: only published courses
            stmt = stmt.where(Course.status == "published")
        elif current_user.role.name == "teacher":
            # Teacher workspace: strictly assigned/created courses (no foreign published courses)
            assigned_subquery = (
                select(CourseTeacher.course_id).where(CourseTeacher.teacher_id == current_user.id)
            )
            stmt = stmt.where(
                or_(
                    Course.creator_id == current_user.id,
                    Course.id.in_(assigned_subquery),
                )
            )
        # Administrators see all courses (no extra filter)

        stmt = stmt.order_by(Course.created_at.desc()).offset(skip).limit(limit)
        courses = db.execute(stmt).unique().scalars().all()

        results: List[CourseResponse] = []
        for course in courses:
            topics_count = db.scalar(
                select(func.count(Topic.id)).where(Topic.course_id == course.id)
            ) or 0
            lessons_count = db.scalar(
                select(func.count(Lesson.id))
                .join(Topic, Topic.id == Lesson.topic_id)
                .where(Topic.course_id == course.id)
            ) or 0

            creator_name = CourseService._resolve_creator_name(course)

            results.append(
                CourseResponse(
                    id=course.id,
                    title=course.title,
                    description=course.description,
                    status=course.status,
                    creator_id=course.creator_id,
                    creator_name=creator_name,
                    topics_count=topics_count,
                    lessons_count=lessons_count,
                    created_at=course.created_at,
                    updated_at=course.updated_at,
                )
            )
        return results

    @staticmethod
    def get_course_detail(
        db: Session,
        course_id: UUID,
        current_user: Optional[User] = None,
    ) -> CourseDetailResponse:
        """Fetch course details with syllabus hierarchy (topics, lessons, resources)."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Course with ID {course_id} not found",
            )

        # Visibility check
        if course.status != "published":
            if not current_user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
            if current_user.role.name == "student":
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Course is not published")
            elif current_user.role.name == "teacher":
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
                        detail="Not authorized to inspect this course",
                    )

        # Query topics with ordered lessons and resources
        topics = (
            db.execute(
                select(Topic)
                .where(Topic.course_id == course.id)
                .order_by(Topic.order, Topic.created_at)
            )
            .scalars()
            .all()
        )

        # Load all prerequisite edges in course
        prereq_edges = (
            db.execute(
                select(TopicPrerequisite.topic_id, TopicPrerequisite.prerequisite_topic_id)
                .join(Topic, Topic.id == TopicPrerequisite.topic_id)
                .where(Topic.course_id == course.id)
            )
            .fetchall()
        )
        prereq_map: dict[UUID, list[UUID]] = {t.id: [] for t in topics}
        for t_id, p_id in prereq_edges:
            if t_id in prereq_map:
                prereq_map[t_id].append(p_id)

        topic_responses: List[TopicResponse] = []
        total_lessons_count = 0

        for topic in topics:
            lessons = (
                db.execute(
                    select(Lesson)
                    .where(Lesson.topic_id == topic.id)
                    .order_by(Lesson.order, Lesson.created_at)
                )
                .scalars()
                .all()
            )
            total_lessons_count += len(lessons)

            lesson_responses: List[LessonResponse] = []
            for lesson in lessons:
                resources = (
                    db.execute(
                        select(LearningResource)
                        .where(LearningResource.lesson_id == lesson.id)
                        .order_by(LearningResource.created_at)
                    )
                    .scalars()
                    .all()
                )
                resource_responses = [
                    ResourceResponse(
                        id=res.id,
                        lesson_id=res.lesson_id,
                        course_id=course.id,
                        title=res.title,
                        type=res.type,
                        content_or_url=res.content_or_url,
                        file_size_bytes=res.file_size_bytes,
                        created_at=res.created_at,
                    )
                    for res in resources
                ]

                lesson_responses.append(
                    LessonResponse(
                        id=lesson.id,
                        topic_id=lesson.topic_id,
                        course_id=course.id,
                        title=lesson.title,
                        description=lesson.description,
                        order=lesson.order,
                        resources=resource_responses,
                        created_at=lesson.created_at,
                        updated_at=lesson.updated_at,
                    )
                )

            topic_responses.append(
                TopicResponse(
                    id=topic.id,
                    course_id=course.id,
                    title=topic.title,
                    description=topic.description,
                    order=topic.order,
                    mastery_threshold=topic.mastery_threshold,
                    prerequisite_topic_ids=prereq_map.get(topic.id, []),
                    lessons=lesson_responses,
                    created_at=topic.created_at,
                    updated_at=topic.updated_at,
                )
            )

        creator_name = CourseService._resolve_creator_name(course)

        return CourseDetailResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=creator_name,
            topics_count=len(topics),
            lessons_count=total_lessons_count,
            topics=topic_responses,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )

    @staticmethod
    def create_course(
        db: Session,
        data: CourseCreateRequest,
        creator: User,
    ) -> CourseResponse:
        """Create a new course in draft status and assign the creator as a teacher."""
        course = Course(
            title=data.title,
            description=data.description,
            status="draft",
            creator_id=creator.id,
        )
        db.add(course)
        db.flush()

        # If creator is teacher, record assignment
        if creator.role.name == "teacher":
            assignment = CourseTeacher(
                course_id=course.id,
                teacher_id=creator.id,
            )
            db.add(assignment)

        # Audit event
        log_audit_event(
            db=db,
            actor_id=creator.id,
            actor_email=creator.email,
            actor_role=creator.role.name,
            action="course.create",
            target_type="course",
            target_id=str(course.id),
            outcome="SUCCESS",
            details={"title": course.title, "status": course.status},
        )
        db.commit()
        db.refresh(course)

        return CourseResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=creator.full_name,
            topics_count=0,
            lessons_count=0,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )

    @staticmethod
    def update_course(
        db: Session,
        course_id: UUID,
        data: CourseUpdateRequest,
        actor: User,
    ) -> CourseResponse:
        """Update course metadata (title, description, status)."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        if data.title is not None:
            course.title = data.title
        if data.description is not None:
            course.description = data.description
        if data.status is not None:
            if data.status == "archived":
                # Unenroll students when archived
                enrollments = db.execute(
                    select(Enrollment).where(Enrollment.course_id == course.id)
                ).scalars().all()
                for enr in enrollments:
                    db.delete(enr)
            course.status = data.status

        log_audit_event(
            db=db,
            actor_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role.name,
            action="course.update",
            target_type="course",
            target_id=str(course.id),
            outcome="SUCCESS",
            details={"title": course.title, "status": course.status},
        )
        db.commit()
        db.refresh(course)

        topics_count = db.scalar(select(func.count(Topic.id)).where(Topic.course_id == course.id)) or 0
        lessons_count = db.scalar(
            select(func.count(Lesson.id))
            .join(Topic, Topic.id == Lesson.topic_id)
            .where(Topic.course_id == course.id)
        ) or 0

        return CourseResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=CourseService._resolve_creator_name(course),
            topics_count=topics_count,
            lessons_count=lessons_count,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )

    @staticmethod
    def archive_course(
        db: Session,
        course_id: UUID,
        actor: User,
    ) -> CourseResponse:
        """Archive a course, unenrolling all students and preparing it for safe deletion."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        # Unenroll all students
        enrollments = db.execute(
            select(Enrollment).where(Enrollment.course_id == course.id)
        ).scalars().all()
        unenrolled_count = len(enrollments)
        for enr in enrollments:
            db.delete(enr)

        course.status = "archived"

        log_audit_event(
            db=db,
            actor_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role.name,
            action="course.archive",
            target_type="course",
            target_id=str(course.id),
            outcome="SUCCESS",
            details={
                "title": course.title,
                "status": "archived",
                "unenrolled_students_count": unenrolled_count,
            },
        )
        db.commit()
        db.refresh(course)

        topics_count = db.scalar(select(func.count(Topic.id)).where(Topic.course_id == course.id)) or 0
        lessons_count = db.scalar(
            select(func.count(Lesson.id))
            .join(Topic, Topic.id == Lesson.topic_id)
            .where(Topic.course_id == course.id)
        ) or 0

        return CourseResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=CourseService._resolve_creator_name(course),
            topics_count=topics_count,
            lessons_count=lessons_count,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )

    @staticmethod
    def draft_course(
        db: Session,
        course_id: UUID,
        actor: User,
    ) -> CourseResponse:
        """Revert a course to draft status."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        course.status = "draft"

        log_audit_event(
            db=db,
            actor_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role.name,
            action="course.draft",
            target_type="course",
            target_id=str(course.id),
            outcome="SUCCESS",
            details={"title": course.title, "status": "draft"},
        )
        db.commit()
        db.refresh(course)

        topics_count = db.scalar(select(func.count(Topic.id)).where(Topic.course_id == course.id)) or 0
        lessons_count = db.scalar(
            select(func.count(Lesson.id))
            .join(Topic, Topic.id == Lesson.topic_id)
            .where(Topic.course_id == course.id)
        ) or 0

        return CourseResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=CourseService._resolve_creator_name(course),
            topics_count=topics_count,
            lessons_count=lessons_count,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )

    @staticmethod
    def delete_course(
        db: Session,
        course_id: UUID,
        actor: User,
    ) -> None:
        """Delete an archived course. Courses cannot be deleted unless first archived."""
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        if course.status != "archived":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Course '{course.title}' cannot be deleted because its status is '{course.status}'. Courses must be archived first to unenroll students safely.",
            )

        course_title = course.title
        course_id_str = str(course.id)

        db.delete(course)
        log_audit_event(
            db=db,
            actor_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role.name,
            action="course.delete",
            target_type="course",
            target_id=course_id_str,
            outcome="SUCCESS",
            details={"title": course_title},
        )
        db.commit()

    @staticmethod
    def publish_course(
        db: Session,
        course_id: UUID,
        actor: User,
    ) -> CourseResponse:
        """Validate course structural integrity and publish the course (DEC-P4-003).

        Quality Gate:
        1. Course must contain at least 1 topic.
        2. Every topic must contain at least 1 lesson.
        3. The prerequisite DAG must be strictly acyclic.
        """
        course = db.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

        # 1. Topic count check
        topics = db.execute(select(Topic).where(Topic.course_id == course.id)).scalars().all()
        if not topics:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Course publication failed: course must have at least one topic.",
            )

        # 2. Topic lessons check
        for topic in topics:
            lesson_count = db.scalar(
                select(func.count(Lesson.id)).where(Lesson.topic_id == topic.id)
            ) or 0
            if lesson_count == 0:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Course publication failed: topic '{topic.title}' (ID {topic.id}) has no lessons.",
                )

        # 3. Acyclicity check
        DAGService.validate_course_graph_is_acyclic(db, course.id)

        # Transition to published
        course.status = "published"

        log_audit_event(
            db=db,
            actor_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role.name,
            action="course.publish",
            target_type="course",
            target_id=str(course.id),
            outcome="SUCCESS",
            details={"status": "published", "topics_count": len(topics)},
        )
        db.commit()
        db.refresh(course)

        total_lessons = db.scalar(
            select(func.count(Lesson.id))
            .join(Topic, Topic.id == Lesson.topic_id)
            .where(Topic.course_id == course.id)
        ) or 0

        return CourseResponse(
            id=course.id,
            title=course.title,
            description=course.description,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=CourseService._resolve_creator_name(course),
            topics_count=len(topics),
            lessons_count=total_lessons,
            created_at=course.created_at,
            updated_at=course.updated_at,
        )
