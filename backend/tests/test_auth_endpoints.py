"""Unit and integration tests for authentication endpoints."""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.role import Role
from app.models.security_audit_event import SecurityAuditEvent
from app.models.session import UserSession
from app.models.user import User


def test_register_student_success(client_with_db: TestClient, db_session: Session) -> None:
    """Public registration must create a student account, issue access token, and set refresh cookie."""
    payload = {
        "email": "newstudent@example.com",
        "password": "Password123!",
        "full_name": "New Student",
    }
    response = client_with_db.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201

    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "newstudent@example.com"
    assert data["user"]["full_name"] == "New Student"
    assert data["user"]["role"] == "student"
    assert data["user"]["is_active"] is True
    assert data["user"]["profile"] is not None

    # Check refresh token cookie was set
    assert "learnova_refresh_token" in response.cookies
    cookie = response.cookies["learnova_refresh_token"]
    assert len(cookie) > 20

    # Verify session row was created in database
    session_row = db_session.query(UserSession).first()
    assert session_row is not None
    assert session_row.is_revoked is False


def test_register_role_escalation_blocked(client_with_db: TestClient) -> None:
    """Passing a role like administrator in registration payload must not escalate privileges."""
    payload = {
        "email": "hacker@example.com",
        "password": "Password123!",
        "full_name": "Hacker",
        "role": "administrator",
    }
    response = client_with_db.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    # Role must strictly remain student
    assert data["user"]["role"] == "student"


def test_register_duplicate_email_fails(client_with_db: TestClient) -> None:
    """Registering with an already existing email must return 409 Conflict."""
    payload = {
        "email": "duplicate@example.com",
        "password": "Password123!",
        "full_name": "First User",
    }
    res1 = client_with_db.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == 201

    res2 = client_with_db.post("/api/v1/auth/register", json=payload)
    assert res2.status_code == 409
    assert "already exists" in res2.json()["detail"]


def test_login_success(client_with_db: TestClient, db_session: Session) -> None:
    """Login with valid credentials returns 200, access token, user info, and cookie."""
    # Seed user
    role = db_session.query(Role).filter(Role.name == "teacher").first()
    user = User(
        email="teacher@example.com",
        hashed_password=hash_password("TeacherPass123!"),
        full_name="Teacher One",
        role_id=role.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()

    response = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "teacher@example.com", "password": "TeacherPass123!"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["user"]["email"] == "teacher@example.com"
    assert data["user"]["role"] == "teacher"
    assert "learnova_refresh_token" in response.cookies


def test_login_invalid_password(client_with_db: TestClient, db_session: Session) -> None:
    """Login with invalid password must return 401."""
    role = db_session.query(Role).filter(Role.name == "student").first()
    user = User(
        email="student@example.com",
        hashed_password=hash_password("ValidPassword123!"),
        full_name="Student",
        role_id=role.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()

    response = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "student@example.com", "password": "WrongPassword!"},
    )
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]


def test_login_deactivated_account_forbidden(client_with_db: TestClient, db_session: Session) -> None:
    """Deactivated accounts must receive 403 Forbidden on login."""
    role = db_session.query(Role).filter(Role.name == "student").first()
    user = User(
        email="inactive@example.com",
        hashed_password=hash_password("ValidPassword123!"),
        full_name="Inactive User",
        role_id=role.id,
        is_active=False,
    )
    db_session.add(user)
    db_session.commit()

    response = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "inactive@example.com", "password": "ValidPassword123!"},
    )
    assert response.status_code == 403
    assert "deactivated" in response.json()["detail"]


def test_refresh_token_rotation(client_with_db: TestClient) -> None:
    """Token refresh rotates the refresh token and returns a fresh access token."""
    # 1. Register to obtain initial cookie
    reg_res = client_with_db.post(
        "/api/v1/auth/register",
        json={"email": "rotator@example.com", "password": "Password123!", "full_name": "Rotator"},
    )
    assert reg_res.status_code == 201
    initial_cookie = reg_res.cookies["learnova_refresh_token"]

    # 2. Call refresh
    client_with_db.cookies.set("learnova_refresh_token", initial_cookie)
    refresh_res = client_with_db.post("/api/v1/auth/refresh")
    assert refresh_res.status_code == 200

    new_data = refresh_res.json()
    assert "access_token" in new_data
    assert "learnova_refresh_token" in refresh_res.cookies
    rotated_cookie = refresh_res.cookies["learnova_refresh_token"]
    # Rotated cookie must be distinct from initial cookie
    assert rotated_cookie != initial_cookie

    # 3. Old cookie must now be revoked and rejected
    client_with_db.cookies.set("learnova_refresh_token", initial_cookie)
    retry_old = client_with_db.post("/api/v1/auth/refresh")
    assert retry_old.status_code == 401


def test_logout_revokes_session(client_with_db: TestClient) -> None:
    """Logout invalidates the session and deletes the refresh cookie."""
    # Register
    reg_res = client_with_db.post(
        "/api/v1/auth/register",
        json={"email": "logoutuser@example.com", "password": "Password123!", "full_name": "Logout User"},
    )
    assert reg_res.status_code == 201
    token = reg_res.json()["access_token"]
    cookie = reg_res.cookies["learnova_refresh_token"]

    # Logout
    client_with_db.cookies.set("learnova_refresh_token", cookie)
    logout_res = client_with_db.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_res.status_code == 200

    # Refresh with logged-out cookie must fail
    refresh_res = client_with_db.post("/api/v1/auth/refresh")
    assert refresh_res.status_code == 401


def test_get_me_profile(client_with_db: TestClient) -> None:
    """GET /me returns user and profile data for authenticated caller."""
    reg_res = client_with_db.post(
        "/api/v1/auth/register",
        json={"email": "meprofile@example.com", "password": "Password123!", "full_name": "Profile Owner"},
    )
    token = reg_res.json()["access_token"]

    me_res = client_with_db.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["email"] == "meprofile@example.com"
    assert me_data["full_name"] == "Profile Owner"
    assert me_data["role"] == "student"


def test_get_me_unauthenticated(client_with_db: TestClient) -> None:
    """GET /me without authorization header must return 401."""
    res = client_with_db.get("/api/v1/auth/me")
    assert res.status_code == 401


def test_google_auth_new_student_auto_provision(
    client_with_db: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Valid Google ID token auto-provisions a student account only."""
    from app.core.config import settings
    from app.services import auth_service

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda token, req, audience=None: {
            "iss": "https://accounts.google.com",
            "sub": "google-sub-123",
            "aud": audience,
            "email": "google.student@gmail.com",
            "email_verified": True,
            "name": "Google Student",
            "picture": "https://lh3.googleusercontent.com/a/default-user=s96-c",
        },
    )

    response = client_with_db.post("/api/v1/auth/google", json={"credential": "valid.jwt.token"})
    assert response.status_code == 200

    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "google.student@gmail.com"
    assert data["user"]["full_name"] == "Google Student"
    assert data["user"]["role"] == "student"
    assert data["user"]["is_active"] is True
    assert data["user"]["profile"]["avatar_url"] == "https://lh3.googleusercontent.com/a/default-user=s96-c"
    assert "learnova_refresh_token" in response.cookies


def test_google_auth_existing_user_preserves_role(
    client_with_db: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Authenticating with Google when user already exists preserves their persisted role."""
    from app.core.config import settings
    from app.services import auth_service

    _seed_test_user(db_session, "existing.teacher@gmail.com", "teacher")

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda token, req, audience=None: {
            "iss": "accounts.google.com",
            "sub": "google-sub-456",
            "aud": audience,
            "email": "existing.teacher@gmail.com",
            "email_verified": True,
            "name": "Existing Teacher",
        },
    )

    response = client_with_db.post("/api/v1/auth/google", json={"credential": "valid.teacher.jwt"})
    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == "existing.teacher@gmail.com"
    assert data["user"]["role"] == "teacher"
    assert "access_token" in data


def test_google_auth_rejects_dev_token_forged_unverified_and_provider_errors(
    client_with_db: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Forged dev tokens, invalid/expired/wrong-aud tokens, unverified emails, and wrong issuers must be rejected."""
    from google.auth.exceptions import TransportError
    from app.core.config import settings
    from app.services import auth_service

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")

    # 1. Forged dev-google-token must be rejected
    r_dev = client_with_db.post(
        "/api/v1/auth/google",
        json={"credential": "dev-google-token:forged@gmail.com:Forged User"},
    )
    assert r_dev.status_code == 401
    assert db_session.query(User).filter(User.email == "forged@gmail.com").first() is None

    # 2. Invalid signature / wrong audience / expired token
    def raise_value_error(*_args, **_kwargs):
        raise ValueError("Token expired or wrong audience")

    monkeypatch.setattr(auth_service.google_id_token, "verify_oauth2_token", raise_value_error)
    r_invalid = client_with_db.post("/api/v1/auth/google", json={"credential": "bad.jwt.token"})
    assert r_invalid.status_code == 401

    # 3. Wrong issuer
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda *_a, **_kw: {
            "iss": "https://evil.example.com",
            "sub": "123",
            "email": "evil@gmail.com",
            "email_verified": True,
        },
    )
    r_iss = client_with_db.post("/api/v1/auth/google", json={"credential": "wrong.iss.jwt"})
    assert r_iss.status_code == 401
    assert db_session.query(User).filter(User.email == "evil@gmail.com").first() is None

    # 4. Unverified email
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda *_a, **_kw: {
            "iss": "https://accounts.google.com",
            "sub": "123",
            "email": "unverified@gmail.com",
            "email_verified": False,
        },
    )
    r_unv = client_with_db.post("/api/v1/auth/google", json={"credential": "unverified.jwt"})
    assert r_unv.status_code == 401
    assert db_session.query(User).filter(User.email == "unverified@gmail.com").first() is None

    # 5. Missing email
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda *_a, **_kw: {
            "iss": "https://accounts.google.com",
            "sub": "123",
            "email_verified": True,
        },
    )
    r_no_email = client_with_db.post("/api/v1/auth/google", json={"credential": "noemail.jwt"})
    assert r_no_email.status_code == 401

    # 6. Transport error -> 503
    def raise_transport_error(*_args, **_kwargs):
        raise TransportError("Network unreachable")

    monkeypatch.setattr(auth_service.google_id_token, "verify_oauth2_token", raise_transport_error)
    r_net = client_with_db.post("/api/v1/auth/google", json={"credential": "net.jwt"})
    assert r_net.status_code == 503


def test_google_auth_non_allowlisted_admin_rejected(
    client_with_db: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An existing administrator whose email is not in ADMIN_EMAIL_ALLOWLIST must be denied Google sign-in."""
    from app.core.config import settings
    from app.services import auth_service

    _seed_test_user(db_session, "nonallow.admin@gmail.com", "administrator")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(
        auth_service.google_id_token,
        "verify_oauth2_token",
        lambda *_a, **_kw: {
            "iss": "https://accounts.google.com",
            "sub": "admin-sub-999",
            "email": "nonallow.admin@gmail.com",
            "email_verified": True,
            "name": "Non Allow Admin",
        },
    )

    res = client_with_db.post("/api/v1/auth/google", json={"credential": "admin.jwt"})
    assert res.status_code == 403


def test_logout_with_bearer_only_revokes_sessions_and_logs_audit(
    client_with_db: TestClient,
    db_session: Session,
) -> None:
    """Logout with Bearer token and no refresh cookie must resolve caller, revoke active sessions, and audit logout."""
    reg_res = client_with_db.post(
        "/api/v1/auth/register",
        json={"email": "bearerlogout@example.com", "password": "Password123!", "full_name": "Bearer Logout"},
    )
    assert reg_res.status_code == 201
    token = reg_res.json()["access_token"]
    user_id = uuid.UUID(reg_res.json()["user"]["id"])

    # Clear cookies so only the Authorization Bearer header is sent
    client_with_db.cookies.clear()
    logout_res = client_with_db.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_res.status_code == 200

    # Active UserSession rows for this user must now be revoked
    active_sessions = (
        db_session.query(UserSession)
        .filter(UserSession.user_id == user_id, UserSession.is_revoked.is_(False))
        .all()
    )
    assert len(active_sessions) == 0

    # SecurityAuditEvent for auth.logout must record the actor_email
    audit = (
        db_session.query(SecurityAuditEvent)
        .filter(
            SecurityAuditEvent.action == "auth.logout",
            SecurityAuditEvent.actor_email == "bearerlogout@example.com",
        )
        .first()
    )
    assert audit is not None
    assert audit.outcome == "SUCCESS"


def _seed_test_user(db_session: Session, email: str, role_name: str, password: str = "ValidPass123!") -> User:
    role = db_session.query(Role).filter(Role.name == role_name).first()
    assert role is not None
    user = User(
        email=email,
        hashed_password=hash_password(password),
        full_name=email.split("@")[0].title(),
        role_id=role.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    return user


def test_role_aware_login_matching_roles_succeed(client_with_db: TestClient, db_session: Session) -> None:
    """Student, teacher, and allowlisted administrator succeed when expected_role matches persisted role."""
    _seed_test_user(db_session, "role.student@example.com", "student")
    _seed_test_user(db_session, "role.teacher@example.com", "teacher")
    _seed_test_user(db_session, "rao.waleed.nadeem@gmail.com", "administrator")

    s_res = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "role.student@example.com", "password": "ValidPass123!", "expected_role": "student"},
    )
    assert s_res.status_code == 200
    assert s_res.json()["user"]["role"] == "student"

    t_res = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "role.teacher@example.com", "password": "ValidPass123!", "expected_role": "teacher"},
    )
    assert t_res.status_code == 200
    assert t_res.json()["user"]["role"] == "teacher"

    a_res = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "  RAO.WALEED.NADEEM@GMAIL.COM ", "password": "ValidPass123!", "expected_role": "administrator"},
    )
    assert a_res.status_code == 200
    assert a_res.json()["user"]["role"] == "administrator"


def test_role_aware_login_mismatches_and_non_allowlisted_admin_rejected(
    client_with_db: TestClient, db_session: Session
) -> None:
    """Role mismatches and non-allowlisted or non-admin accounts selecting administrator must be rejected."""
    _seed_test_user(db_session, "mismatch.student@example.com", "student")
    _seed_test_user(db_session, "mismatch.teacher@example.com", "teacher")
    _seed_test_user(db_session, "rogue.admin@example.com", "administrator")
    _seed_test_user(db_session, "zainmaqsood449@gmail.com", "student")

    # Student selecting Teacher
    r1 = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "mismatch.student@example.com", "password": "ValidPass123!", "expected_role": "teacher"},
    )
    assert r1.status_code == 403

    # Teacher selecting Administrator
    r2 = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "mismatch.teacher@example.com", "password": "ValidPass123!", "expected_role": "administrator"},
    )
    assert r2.status_code == 403

    # Non-allowlisted email with administrator DB role selecting Administrator
    r3 = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "rogue.admin@example.com", "password": "ValidPass123!", "expected_role": "administrator"},
    )
    assert r3.status_code == 403

    # Allowlisted email whose DB role is student (not administrator) selecting Administrator
    r4 = client_with_db.post(
        "/api/v1/auth/login",
        json={"email": "zainmaqsood449@gmail.com", "password": "ValidPass123!", "expected_role": "administrator"},
    )
    assert r4.status_code == 403

    # Browser-supplied role cannot change persisted role
    db_user = db_session.query(User).filter(User.email == "zainmaqsood449@gmail.com").first()
    assert db_user is not None
    assert db_user.role.name == "student"



