-- עמית מצטרף לבני המשפחה שאפשר לשייך אליהם משימות, חוגים ואירועים.

alter table public.tasks drop constraint tasks_assignee_check;
alter table public.tasks
  add constraint tasks_assignee_check check (assignee in ('shir', 'michal', 'eitan', 'amit'));

alter table public.events drop constraint events_person_check;
alter table public.events
  add constraint events_person_check check (person in ('shir', 'michal', 'eitan', 'amit'));
