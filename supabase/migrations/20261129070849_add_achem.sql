-- אצ׳ם מצטרף לבני המשפחה (משימות, חוגים ואירועים, ובחירת "על מי" בתזכורות).

alter table public.tasks drop constraint tasks_assignee_check;
alter table public.tasks
  add constraint tasks_assignee_check check (assignee in ('shir', 'michal', 'eitan', 'amit', 'achem'));

alter table public.events drop constraint events_person_check;
alter table public.events
  add constraint events_person_check check (person in ('shir', 'michal', 'eitan', 'amit', 'achem'));

alter table public.push_subscriptions drop constraint push_subscriptions_people_check;
alter table public.push_subscriptions
  add constraint push_subscriptions_people_check check (people <@ array['shir', 'michal', 'eitan', 'amit', 'achem']);
