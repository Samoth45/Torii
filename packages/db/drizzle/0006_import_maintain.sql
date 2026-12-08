-- T-302 (specs 2.2, 6.5): the import refreshes the statistics of its work tables (`analyze`) before
-- computing the differences. Postgres 17 gives that right without ownership through MAINTAIN.
GRANT MAINTAIN ON app.anime_dataset_load_entries, app.anime_dataset_load_dead TO app_import;
