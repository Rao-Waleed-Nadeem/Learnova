"""Safe one-time administrator bootstrap CLI for allowlisted Learnova owners."""

import os
import sys
import uuid

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.profile import UserProfile
from app.models.role import Role
from app.models.user import User


def bootstrap_allowlisted_admins() -> int:
    """Provision or verify allowlisted administrator accounts using ADMIN_BOOTSTRAP_PASSWORD."""
    bootstrap_password = os.getenv("ADMIN_BOOTSTRAP_PASSWORD", "").strip()
    if len(bootstrap_password) < 8:
        print(
            "ERROR: Set ADMIN_BOOTSTRAP_PASSWORD (minimum 8 characters) in the environment before running.",
            file=sys.stderr,
        )
        return 1

    allowlist = sorted(settings.admin_allowlist_set)
    if not allowlist:
        print("ERROR: ADMIN_EMAIL_ALLOWLIST is empty.", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        admin_role = db.scalar(select(Role).where(Role.name == "administrator"))
        if not admin_role:
            print("ERROR: Canonical 'administrator' role not found in database.", file=sys.stderr)
            return 1

        for email in allowlist:
            user = db.scalar(select(User).where(User.email == email))
            if not user:
                default_name = email.split("@")[0].replace(".", " ").title()
                new_user = User(
                    id=uuid.uuid4(),
                    email=email,
                    hashed_password=hash_password(bootstrap_password),
                    full_name=default_name,
                    role_id=admin_role.id,
                    is_active=True,
                )
                db.add(new_user)
                db.flush()
                db.add(
                    UserProfile(
                        id=uuid.uuid4(),
                        user_id=new_user.id,
                        department="Platform Governance",
                        preferences={"theme": "system", "email_notifications": True},
                    )
                )
                print(f"CREATED administrator account: {email}")
            else:
                changed = False
                if user.role_id != admin_role.id:
                    user.role_id = admin_role.id
                    changed = True
                if not user.is_active:
                    user.is_active = True
                    changed = True
                status_msg = "UPDATED to administrator" if changed else "VERIFIED administrator"
                print(f"{status_msg}: {email}")

        db.commit()
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(bootstrap_allowlisted_admins())
