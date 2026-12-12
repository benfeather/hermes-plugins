"""The span of time a filter narrows rows to, as the page's From and To days set it."""

from dataclasses import dataclass
from datetime import datetime
from typing import ClassVar

from pydantic import BaseModel, ConfigDict, Field

from .indexes import aware


@dataclass(frozen=True)
class DayRange:
    """The instants from `start`, inclusive, up to `before`, exclusive; None leaves that end open.

    Both ends name their time zone, so they compare with Honcho's times.
    """

    start: datetime | None = None
    before: datetime | None = None

    def holds(self, when: datetime) -> bool:
        """Whether `when`, which names its time zone, falls in the range."""
        return (self.start is None or when >= self.start) and (
            self.before is None or when < self.before
        )

    def honcho_filter(self, field: str) -> dict[str, object]:
        """Honcho's list filter for rows whose `field` falls in the range, or none when it is open."""
        bounds: dict[str, str] = {}
        if self.start is not None:
            bounds["gte"] = self.start.isoformat()
        if self.before is not None:
            bounds["lt"] = self.before.isoformat()
        return {field: bounds} if bounds else {}


class DayRangeQuery(BaseModel):
    """A route's query holding the page's `from` and `before` instants, read as UTC when they name
    no time zone."""

    model_config: ClassVar[ConfigDict] = ConfigDict(populate_by_name=True)

    start: datetime | None = Field(default=None, validation_alias="from")
    before: datetime | None = None

    @property
    def days(self) -> DayRange:
        """The query's range."""
        return DayRange(
            self.start and aware(self.start), self.before and aware(self.before)
        )
