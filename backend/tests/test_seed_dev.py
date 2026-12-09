"""Unit and integration tests for the development database seed CLI."""

from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.cli.seed import seed_database
from app.core.config import settings
from app.models.assessment import Assessment, AssessmentQuestion
from app.models.course import Course
from app.models.course_teacher import CourseTeacher
from app.models.gamification import Badge, Challenge, GamificationProfile
from app.models.lesson import Lesson
from app.models.question import Question
from app.models.resource import LearningResource
from app.models.role import Role
from app.models.topic import Topic
from app.models.user import User
from app.services.media_service import MEDIA_URI_PREFIX, MediaService


def test_seed_blocked_in_production(db_session: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify that seed_database strictly blocks execution in production."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")

    with pytest.raises(RuntimeError) as exc_info:
        seed_database(db=db_session)

    assert "forbidden in environment 'production'" in str(exc_info.value)


def test_seed_canonical_roles_in_development(
    db_session: Session, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Verify that seed_database populates the 3 approved canonical roles."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))

    seed_database(db=db_session)

    roles = db_session.scalars(select(Role)).all()
    role_names = {r.name for r in roles}

    assert "student" in role_names
    assert "teacher" in role_names
    assert "administrator" in role_names
    assert len(roles) == 3


def test_seed_idempotent_on_rerun(
    db_session: Session, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Verify that rerunning seed_database does not throw duplicate errors or duplicate rows."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))

    # Run twice
    seed_database(db=db_session)
    seed_database(db=db_session)

    assert len(db_session.scalars(select(Role)).all()) == 3
    assert len(db_session.scalars(select(User)).all()) == 3
    assert len(db_session.scalars(select(Course)).all()) == 10
    assert len(db_session.scalars(select(Question)).all()) == 100
    assert len(db_session.scalars(select(Assessment)).all()) == 30


def test_seed_populates_demo_accounts_badges_challenges_and_ten_courses(
    db_session: Session, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Verify full dev bootstrap: 3 demo accounts, badges, challenges, 10 Mam Faryal courses, Qs, assignments, and media."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path))

    seed_database(db=db_session)

    # 1. Exactly the 3 canonical demo accounts (personal accounts excluded)
    users_by_email = {u.email: u for u in db_session.scalars(select(User)).all()}
    assert set(users_by_email.keys()) == {
        "student@learnova.edu",
        "teacher@learnova.edu",
        "admin@learnova.edu",
    }
    assert "haseeb@gmail.com" not in users_by_email
    teacher = users_by_email["teacher@learnova.edu"]
    assert teacher.full_name == "Mam Faryal"
    student = users_by_email["student@learnova.edu"]
    assert db_session.scalars(select(GamificationProfile).where(GamificationProfile.student_id == student.id)).first() is not None

    # 2. All 7 badges and 3 challenges (including streak badge and streak_target challenge)
    badges = db_session.scalars(select(Badge)).all()
    assert len(badges) == 7
    assert any(b.id == "badge-streak" for b in badges)
    challenges = db_session.scalars(select(Challenge)).all()
    assert len(challenges) == 3
    assert any(ch.challenge_type == "streak_target" for ch in challenges)

    # 3. 10 published courses assigned to Mam Faryal with 3 topics, 6 lessons, 10 questions, 3 assessments each
    courses = db_session.scalars(select(Course)).all()
    assert len(courses) == 10
    assigned_course_ids = {ct.course_id for ct in db_session.scalars(select(CourseTeacher).where(CourseTeacher.teacher_id == teacher.id)).all()}
    for c in courses:
        assert c.status == "published"
        assert c.creator_id == teacher.id
        assert c.id in assigned_course_ids
        assert len(db_session.scalars(select(Question).where(Question.course_id == c.id, Question.status == "approved")).all()) == 10

    assert len(db_session.scalars(select(Topic)).all()) == 30
    assert len(db_session.scalars(select(Lesson)).all()) == 60
    assert len(db_session.scalars(select(Assessment)).all()) == 30
    assert len(db_session.scalars(select(AssessmentQuestion)).all()) == 120

    # 4. Generated downloadable study files exist on disk under tmp_path and resolve via MediaService
    media_resources = db_session.scalars(
        select(LearningResource).where(LearningResource.content_or_url.like(f"{MEDIA_URI_PREFIX}%"))
    ).all()
    assert len(media_resources) == 20
    for res in media_resources:
        resolved_path, _filename = MediaService.resolve_media_path(res.content_or_url)
        assert resolved_path.is_file()
        assert res.file_size_bytes == resolved_path.stat().st_size
        if resolved_path.suffix == ".pdf":
            assert resolved_path.read_bytes().startswith(b"%PDF-1.4")
