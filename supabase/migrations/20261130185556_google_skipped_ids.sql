-- המזהים בגוגל של מה שהאפליקציה לא יודעת להציג (כדי לספור בלי כפילויות בין סבבים)
alter table app_private.google_links add column skipped_ids text[] not null default '{}';
