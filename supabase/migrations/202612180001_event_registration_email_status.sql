-- Track asynchronous notification outcomes without losing submitted registrations.
begin;
alter table public.event_registrations
  add column if not exists email_status text not null default 'pending'
    check (email_status in ('pending','sent','failed')),
  add column if not exists email_error_code text;
update public.event_registrations
set email_status = case when email_notified_at is not null then 'sent' else 'pending' end
where email_status = 'pending';
commit;
