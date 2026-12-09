"""Automated tests for Course Catalog, Hierarchy, Teacher Scoping, and Publication Gates (SSD-01, SSD-07)."""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.course import Course
from app.models.course_teacher import CourseTeacher
from app.models.lesson import Lesson
from app.models.resource import LearningResource
from app.models.role import Role
from app.models.topic import Topic
from app.models.user import User


@pytest.fixture
def seed_test_users(db_session: Session):
    """Seed test accounts for admin, teacher1, teacher2, and student."""
    role_admin = db_session.query(Role).filter_by(name="administrator").first()
    role_teacher = db_session.query(Role).filter_by(name="teacher").first()
    role_student = db_session.query(Role).filter_by(name="student").first()

    admin = User(
        email="admin@learnova.test",
        hashed_password=hash_password("AdminPass123!"),
        full_name="Admin User",
        role_id=role_admin.id,
    )
    teacher1 = User(
        email="teacher1@learnova.test",
        hashed_password=hash_password("Teacher1Pass123!"),
        full_name="Teacher One",
        role_id=role_teacher.id,
    )
    teacher2 = User(
        email="teacher2@learnova.test",
        hashed_password=hash_password("Teacher2Pass123!"),
        full_name="Teacher Two",
        role_id=role_teacher.id,
    )
    student = User(
        email="student@learnova.test",
        hashed_password=hash_password("StudentPass123!"),
        full_name="Student Learner",
        role_id=role_student.id,
    )
    db_session.add_all([admin, teacher1, teacher2, student])
    db_session.commit()

    return {
        "admin": admin,
        "teacher1": teacher1,
        "teacher2": teacher2,
        "student": student,
    }


def auth_header(user: User) -> dict:
    """Generate authorization header with valid JWT."""
    token = create_access_token(subject=str(user.id), role=user.role.name)
    return {"Authorization": f"Bearer {token}"}


def test_catalog_filters_draft_courses(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-01: Public and student catalog lists only published courses."""
    users = seed_test_users
    teacher = users["teacher1"]
    student = users["student"]

    # Create one draft course and one published course
    c_draft = Course(title="Draft Course", status="draft", creator_id=teacher.id)
    c_pub = Course(title="Published Course", status="published", creator_id=teacher.id)
    db_session.add_all([c_draft, c_pub])
    db_session.commit()

    # Unauthenticated visitor
    res_pub = client_with_db.get("/api/v1/courses")
    assert res_pub.status_code == 200
    titles = [c["title"] for c in res_pub.json()]
    assert "Published Course" in titles
    assert "Draft Course" not in titles

    # Student visitor
    res_student = client_with_db.get("/api/v1/courses", headers=auth_header(student))
    assert res_student.status_code == 200
    student_titles = [c["title"] for c in res_student.json()]
    assert "Published Course" in student_titles
    assert "Draft Course" not in student_titles


def test_teacher_views_own_draft_courses(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-02: Teachers view their assigned/created draft courses and published courses."""
    users = seed_test_users
    teacher1 = users["teacher1"]
    teacher2 = users["teacher2"]

    c1 = Course(title="Teacher1 Draft", status="draft", creator_id=teacher1.id)
    c2 = Course(title="Teacher2 Draft", status="draft", creator_id=teacher2.id)
    c_pub = Course(title="Shared Published", status="published", creator_id=teacher2.id)
    db_session.add_all([c1, c2, c_pub])
    db_session.commit()

    # Teacher1 view
    res = client_with_db.get("/api/v1/courses", headers=auth_header(teacher1))
    assert res.status_code == 200
    titles = [c["title"] for c in res.json()]
    assert "Teacher1 Draft" in titles
    assert "Shared Published" not in titles
    assert "Teacher2 Draft" not in titles

    # Teacher1 catalog exploration view: scope=catalog returns published
    res_cat = client_with_db.get("/api/v1/courses?scope=catalog", headers=auth_header(teacher1))
    assert res_cat.status_code == 200
    cat_titles = [c["title"] for c in res_cat.json()]
    assert "Shared Published" in cat_titles
    assert "Teacher1 Draft" not in cat_titles


def test_admin_views_all_courses(client_with_db: TestClient, db_session: Session, seed_test_users):
    """Admins view all courses regardless of status or assignment."""
    users = seed_test_users
    admin = users["admin"]
    teacher1 = users["teacher1"]

    c1 = Course(title="Admin Course Draft", status="draft", creator_id=teacher1.id)
    c2 = Course(title="Admin Course Published", status="published", creator_id=teacher1.id)
    db_session.add_all([c1, c2])
    db_session.commit()

    res = client_with_db.get("/api/v1/courses", headers=auth_header(admin))
    assert res.status_code == 200
    titles = [c["title"] for c in res.json()]
    assert "Admin Course Draft" in titles
    assert "Admin Course Published" in titles


def test_student_forbidden_from_curriculum_crud(client_with_db: TestClient, seed_test_users):
    """AC-P4-05: Students are strictly forbidden from creating courses."""
    student = seed_test_users["student"]
    res = client_with_db.post(
        "/api/v1/courses",
        json={"title": "Hacker Course", "description": "Student created"},
        headers=auth_header(student),
    )
    assert res.status_code == 403


def test_get_course_hierarchy(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-03: Full syllabus hierarchy with synthesized course_id on lesson and resource."""
    teacher = seed_test_users["teacher1"]

    course = Course(title="Full Stack Python", status="published", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    topic = Topic(course_id=course.id, title="Basics", order=1)
    db_session.add(topic)
    db_session.flush()

    lesson = Lesson(topic_id=topic.id, title="Intro Lesson", order=1)
    db_session.add(lesson)
    db_session.flush()

    resource = LearningResource(
        lesson_id=lesson.id,
        title="Python Cheat Sheet",
        type="document",
        content_or_url="https://learnova.test/docs/python.pdf",
    )
    db_session.add(resource)
    db_session.commit()

    res = client_with_db.get(f"/api/v1/courses/{course.id}")
    assert res.status_code == 200
    data = res.json()
    assert data["title"] == "Full Stack Python"
    assert len(data["topics"]) == 1
    t = data["topics"][0]
    assert t["title"] == "Basics"
    assert len(t["lessons"]) == 1
    l = t["lessons"][0]
    assert l["title"] == "Intro Lesson"
    assert l["course_id"] == str(course.id)  # synthesized
    assert len(l["resources"]) == 1
    r = l["resources"][0]
    assert r["title"] == "Python Cheat Sheet"
    assert r["course_id"] == str(course.id)  # synthesized


def test_teacher_cannot_edit_unassigned_course(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-04: Teacher cannot mutate an unassigned course."""
    teacher1 = seed_test_users["teacher1"]
    teacher2 = seed_test_users["teacher2"]

    course = Course(title="Teacher1 Only Course", status="draft", creator_id=teacher1.id)
    db_session.add(course)
    db_session.commit()

    # Teacher2 attempts to update Teacher1's course
    res = client_with_db.patch(
        f"/api/v1/courses/{course.id}",
        json={"title": "Hacked Title"},
        headers=auth_header(teacher2),
    )
    assert res.status_code == 403


def test_publish_empty_course_rejected(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-06: Publishing an empty course (0 topics) is rejected with 422."""
    teacher = seed_test_users["teacher1"]
    course = Course(title="Empty Course", status="draft", creator_id=teacher.id)
    db_session.add(course)
    db_session.commit()

    res = client_with_db.post(f"/api/v1/courses/{course.id}/publish", headers=auth_header(teacher))
    assert res.status_code == 422
    assert "at least one topic" in res.json()["detail"].lower()


def test_publish_course_with_empty_topic_rejected(client_with_db: TestClient, db_session: Session, seed_test_users):
    """AC-P4-07: Publishing a course where topic has 0 lessons is rejected with 422."""
    teacher = seed_test_users["teacher1"]
    course = Course(title="Incomplete Course", status="draft", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    topic = Topic(course_id=course.id, title="Empty Topic", order=1)
    db_session.add(topic)
    db_session.commit()

    res = client_with_db.post(f"/api/v1/courses/{course.id}/publish", headers=auth_header(teacher))
    assert res.status_code == 422
    assert "has no lessons" in res.json()["detail"].lower()


def test_publish_valid_course_success(client_with_db: TestClient, db_session: Session, seed_test_users):
    """Valid course with topics and lessons transitions to published successfully."""
    teacher = seed_test_users["teacher1"]
    course = Course(title="Ready Course", status="draft", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    topic = Topic(course_id=course.id, title="Module 1", order=1)
    db_session.add(topic)
    db_session.flush()

    lesson = Lesson(topic_id=topic.id, title="Lesson 1", order=1)
    db_session.add(lesson)
    db_session.commit()

    res = client_with_db.post(f"/api/v1/courses/{course.id}/publish", headers=auth_header(teacher))
    assert res.status_code == 200
    assert res.json()["status"] == "published"


def test_get_student_lesson_completions_endpoint(client_with_db: TestClient, db_session: Session, seed_test_users):
    """Student can retrieve recorded lesson completions via /api/v1/students/me/lesson-completions."""
    from app.models.enrollment import Enrollment

    student = seed_test_users["student"]
    teacher = seed_test_users["teacher1"]

    course = Course(title="Complete Test Course", status="published", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    topic = Topic(course_id=course.id, title="Module 1", order=1)
    db_session.add(topic)
    db_session.flush()

    lesson = Lesson(topic_id=topic.id, title="Lesson 1", order=1)
    db_session.add(lesson)
    db_session.flush()

    enrollment = Enrollment(student_id=student.id, course_id=course.id, status="active")
    db_session.add(enrollment)
    db_session.commit()

    # Complete the lesson
    res_comp = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/complete", headers=auth_header(student)
    )
    assert res_comp.status_code == 200
    assert res_comp.json()["lesson_id"] == str(lesson.id)

    # Retrieve completions via /students/me/lesson-completions
    res_list1 = client_with_db.get(
        "/api/v1/students/me/lesson-completions", headers=auth_header(student)
    )
    assert res_list1.status_code == 200
    items1 = res_list1.json()
    assert len(items1) >= 1
    assert any(c["lesson_id"] == str(lesson.id) for c in items1)

    # Retrieve completions via /lessons/completions
    res_list2 = client_with_db.get(
        f"/api/v1/lessons/completions?course_id={course.id}", headers=auth_header(student)
    )
    assert res_list2.status_code == 200
    items2 = res_list2.json()
    assert len(items2) == 1
    assert items2[0]["lesson_id"] == str(lesson.id)


def test_course_lifecycle_archive_draft_delete(client_with_db: TestClient, db_session: Session, seed_test_users):
    """Verify archive unenrolls students, draft status, and delete requires archive first."""
    from app.models.enrollment import Enrollment

    student = seed_test_users["student"]
    teacher = seed_test_users["teacher1"]

    course = Course(title="Lifecycle Test Course", status="published", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    enrollment = Enrollment(student_id=student.id, course_id=course.id, status="active")
    db_session.add(enrollment)
    db_session.commit()

    # Attempting to delete published course must fail (400)
    del_fail = client_with_db.delete(f"/api/v1/courses/{course.id}", headers=auth_header(teacher))
    assert del_fail.status_code == 400
    assert "archive" in del_fail.json()["detail"].lower()

    # Archive the course
    res_arch = client_with_db.post(f"/api/v1/courses/{course.id}/archive", headers=auth_header(teacher))
    assert res_arch.status_code == 200
    assert res_arch.json()["status"] == "archived"

    # Verify student is unenrolled
    enr_check = db_session.query(Enrollment).filter_by(course_id=course.id).first()
    assert enr_check is None

    # Draft the course
    res_draft = client_with_db.post(f"/api/v1/courses/{course.id}/draft", headers=auth_header(teacher))
    assert res_draft.status_code == 200
    assert res_draft.json()["status"] == "draft"

    # Attempting to delete draft course must also fail
    del_draft_fail = client_with_db.delete(f"/api/v1/courses/{course.id}", headers=auth_header(teacher))
    assert del_draft_fail.status_code == 400

    # Archive again
    client_with_db.post(f"/api/v1/courses/{course.id}/archive", headers=auth_header(teacher))

    # Now delete succeeds
    del_success = client_with_db.delete(f"/api/v1/courses/{course.id}", headers=auth_header(teacher))
    assert del_success.status_code == 204

    # Confirm course is gone
    deleted_check = db_session.query(Course).filter_by(id=course.id).first()
    assert deleted_check is None


def test_catalog_exposes_creator_name_and_assigned_teacher_fallback(
    client_with_db: TestClient, db_session: Session, seed_test_users
):
    """Catalog endpoint populates creator_name from course creator or assigned teacher fallback."""
    users = seed_test_users
    teacher1 = users["teacher1"]
    teacher2 = users["teacher2"]
    student = users["student"]

    c_direct = Course(title="Direct Creator Course", status="published", creator_id=teacher1.id)
    c_fallback = Course(title="Assigned Teacher Course", status="published", creator_id=None)
    db_session.add_all([c_direct, c_fallback])
    db_session.flush()

    db_session.add(CourseTeacher(course_id=c_fallback.id, teacher_id=teacher2.id))
    db_session.commit()

    res = client_with_db.get("/api/v1/courses?scope=catalog", headers=auth_header(student))
    assert res.status_code == 200
    by_title = {item["title"]: item for item in res.json()}
    assert by_title["Direct Creator Course"]["creator_name"] == teacher1.full_name
    assert by_title["Assigned Teacher Course"]["creator_name"] == teacher2.full_name


def test_upload_and_download_resource_file_end_to_end(
    client_with_db: TestClient, db_session: Session, seed_test_users, monkeypatch, tmp_path
):
    """Teacher uploads file to backend/media/ and enrolled student downloads and previews it securely."""
    from app.core.config import settings
    from app.models.enrollment import Enrollment

    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))

    teacher = seed_test_users["teacher1"]
    student = seed_test_users["student"]

    course = Course(title="Media Storage Course", status="published", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()

    topic = Topic(course_id=course.id, title="Topic 1", order=1)
    db_session.add(topic)
    db_session.flush()

    lesson = Lesson(topic_id=topic.id, title="Lesson 1", order=1)
    db_session.add(lesson)
    db_session.flush()

    enrollment = Enrollment(student_id=student.id, course_id=course.id, status="active")
    db_session.add(enrollment)
    db_session.commit()

    pdf_bytes = b"%PDF-1.4\n%Learnova test PDF payload\n%%EOF"
    res_up = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("lecture notes (v1).pdf", pdf_bytes, "application/pdf")},
        headers=auth_header(teacher),
    )
    assert res_up.status_code == 201
    up_data = res_up.json()
    assert up_data["is_uploaded_file"] is True
    assert up_data["original_filename"] == "lecture_notes_v1.pdf"
    assert up_data["download_url"] == f"/api/v1/resources/{up_data['id']}/download"
    assert up_data["file_size_bytes"] == len(pdf_bytes)
    assert up_data["content_or_url"].startswith(f"media://resources/{course.id}/{lesson.id}/")
    assert str(tmp_path) not in up_data["content_or_url"]

    # Confirm physical file exists under tmp_path/resources/{course_id}/{lesson_id}/
    stored_rel = up_data["content_or_url"][len("media://") :]
    physical_file = tmp_path / stored_rel
    assert physical_file.is_file()
    assert physical_file.read_bytes() == pdf_bytes

    # Enrolled student downloads file (attachment)
    res_dl = client_with_db.get(up_data["download_url"], headers=auth_header(student))
    assert res_dl.status_code == 200
    assert res_dl.content == pdf_bytes
    assert "attachment" in res_dl.headers.get("content-disposition", "")
    assert "lecture_notes_v1.pdf" in res_dl.headers.get("content-disposition", "")
    assert res_dl.headers.get("x-content-type-options") == "nosniff"

    # Enrolled student previews PDF inline
    res_inline = client_with_db.get(f"{up_data['download_url']}?inline=true", headers=auth_header(student))
    assert res_inline.status_code == 200
    assert res_inline.content == pdf_bytes
    assert "inline" in res_inline.headers.get("content-disposition", "")


def test_upload_resource_validation_and_authorization(
    client_with_db: TestClient, db_session: Session, seed_test_users, monkeypatch, tmp_path
):
    """Upload enforces extension/empty checks and RBAC; download enforces active enrollment."""
    from app.core.config import settings

    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))

    teacher1 = seed_test_users["teacher1"]
    teacher2 = seed_test_users["teacher2"]
    student = seed_test_users["student"]

    course = Course(title="Auth Media Course", status="published", creator_id=teacher1.id)
    db_session.add(course)
    db_session.flush()
    topic = Topic(course_id=course.id, title="T1", order=1)
    db_session.add(topic)
    db_session.flush()
    lesson = Lesson(topic_id=topic.id, title="L1", order=1)
    db_session.add(lesson)
    db_session.commit()

    # 1. Student cannot upload
    res_stu = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
        headers=auth_header(student),
    )
    assert res_stu.status_code == 403

    # 2. Unassigned teacher cannot upload
    res_t2 = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
        headers=auth_header(teacher2),
    )
    assert res_t2.status_code == 403

    # 3. Unsupported executable extension rejected (422)
    res_bad_ext = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("payload.exe", b"MZ", "application/octet-stream")},
        headers=auth_header(teacher1),
    )
    assert res_bad_ext.status_code == 422

    # 4. Empty file rejected (422)
    res_empty = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("empty.txt", b"", "text/plain")},
        headers=auth_header(teacher1),
    )
    assert res_empty.status_code == 422

    # 5. Valid upload by teacher1, but unenrolled student cannot download (403)
    res_ok = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("study.txt", b"Unit notes", "text/plain")},
        headers=auth_header(teacher1),
    )
    assert res_ok.status_code == 201
    dl_url = res_ok.json()["download_url"]

    res_unenrolled = client_with_db.get(dl_url, headers=auth_header(student))
    assert res_unenrolled.status_code == 403


def test_delete_resource_cleans_up_media_file(
    client_with_db: TestClient, db_session: Session, seed_test_users, monkeypatch, tmp_path
):
    """Deleting an uploaded resource also deletes the stored file from backend/media."""
    from app.core.config import settings

    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))
    teacher = seed_test_users["teacher1"]

    course = Course(title="Cleanup Course", status="published", creator_id=teacher.id)
    db_session.add(course)
    db_session.flush()
    topic = Topic(course_id=course.id, title="T1", order=1)
    db_session.add(topic)
    db_session.flush()
    lesson = Lesson(topic_id=topic.id, title="L1", order=1)
    db_session.add(lesson)
    db_session.commit()

    res_up = client_with_db.post(
        f"/api/v1/lessons/{lesson.id}/resources/upload",
        files={"file": ("handout.md", b"# Handout\nRead carefully.", "text/markdown")},
        headers=auth_header(teacher),
    )
    assert res_up.status_code == 201
    up_data = res_up.json()
    physical_file = tmp_path / up_data["content_or_url"][len("media://") :]
    assert physical_file.is_file()

    res_del = client_with_db.delete(
        f"/api/v1/resources/{up_data['id']}",
        headers=auth_header(teacher),
    )
    assert res_del.status_code == 204
    assert not physical_file.exists()
