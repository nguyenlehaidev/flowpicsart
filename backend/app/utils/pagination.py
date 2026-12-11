import math
from typing import Callable, List, TypeVar

from sqlalchemy.orm import Query

from app.schemas.common import PaginatedResponse

TModel = TypeVar("TModel")
TOut = TypeVar("TOut")


def paginate_query(
    query: Query,
    page: int,
    page_size: int,
    serializer: Callable[[TModel], TOut],
) -> PaginatedResponse[TOut]:
    """Reusable SQLAlchemy pagination helper returning a standard PaginatedResponse."""
    total = query.count()
    rows: List[TModel] = query.offset((page - 1) * page_size).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size))
    return PaginatedResponse(
        items=[serializer(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
