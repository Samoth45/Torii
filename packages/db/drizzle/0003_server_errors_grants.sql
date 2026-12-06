-- T-110 (specs 2.2, 2.7): server_errors has no user data and no RLS. The API only appends,
-- the cleanup job reads and purges after 30 days (D-17). Identity columns need no sequence grant.
GRANT INSERT ON app.server_errors TO app_api;
--> statement-breakpoint
GRANT SELECT, DELETE ON app.server_errors TO app_jobs;
