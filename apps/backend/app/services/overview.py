"""Aggregate recorded outcomes only. Do not select questions, email or journal text."""
from datetime import timedelta
from sqlalchemy import select, func, distinct
from app.models.analytics_event import AnalyticsEvent as Event
from app.models.user import User


async def indicators(db, activity, now, start):
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    active_today = await db.scalar(select(func.count(distinct(activity.c.uid))).where(activity.c.at >= today))
    new_today = await db.scalar(select(func.count(User.id)).where(User.created_at.between(today, now)))
    welcome = await db.scalar(select(func.count(distinct(User.id))).join(Event, Event.user_id == User.id)
                              .where(User.created_at.between(start, now), Event.event_type == "welcome_completed",
                                     Event.timestamp.between(User.created_at, now)))
    repeated = (select(activity.c.uid, func.count().label("n")).where(activity.c.kind == "tarot")
                .group_by(activity.c.uid).subquery())
    repeats = await db.scalar(select(func.sum(repeated.c.n - 1)))
    steps = select(activity.c.kind, activity.c.at, func.lag(activity.c.kind).over(
        partition_by=activity.c.uid, order_by=(activity.c.at, activity.c.kind)).label("prev"),
        func.lag(activity.c.at).over(partition_by=activity.c.uid,
                                     order_by=(activity.c.at, activity.c.kind)).label("before")).subquery()
    changes = await db.scalar(select(func.count()).select_from(steps).where(
        steps.c.prev != steps.c.kind, steps.c.at > steps.c.before, steps.c.at - steps.c.before <= timedelta(minutes=30)))
    return dict(today=active_today, new_today=new_today, onboarded=welcome, repeats=repeats or 0, changes=changes)
