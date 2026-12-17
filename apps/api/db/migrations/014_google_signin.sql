-- Service login only. Existing profile grants are column-specific.
alter table app_users add column google_subject text
  check (google_subject is null or
    (length(google_subject) between 1 and 255 and role <> 'admin' and email_verified_at is not null));
create unique index app_users_google_subject_key on app_users (google_subject)
  where google_subject is not null;
