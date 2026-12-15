-- Deleting a user must find linked jobs for ON DELETE SET NULL. Completed
-- unlinking leaves a NULL user_id, which need not occupy this lookup index.
-- The migration runner uses one transaction. Use an approved write pause.
set local lock_timeout = '3s';
create index account_deletion_jobs_user_idx on account_deletion_jobs (user_id)
  where user_id is not null;
