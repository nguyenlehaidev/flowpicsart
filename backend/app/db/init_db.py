from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.admin_user import AdminUser


def init_db(db: Session) -> None:
    """Seed the default administrator account if it does not exist."""
    existing = db.query(AdminUser).filter(AdminUser.username == settings.DEFAULT_ADMIN_USERNAME).first()
    if not existing:
        admin = AdminUser(
            username=settings.DEFAULT_ADMIN_USERNAME,
            email=settings.DEFAULT_ADMIN_EMAIL,
            full_name=settings.DEFAULT_ADMIN_FULL_NAME,
            hashed_password=hash_password(settings.DEFAULT_ADMIN_PASSWORD),
            role="superadmin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
