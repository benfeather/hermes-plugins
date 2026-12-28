# Migrations

Each `.sql` file here changes the companions database once. `storage.py` runs the ones a database has not had, in the order of their file names, when it opens the database.

- To change the schema, add a file named `<number>_<what it does>.sql`, such as `0001_create_session.sql`. Never edit or rename one that has shipped.
- Write no `BEGIN` or `COMMIT`: every pending migration runs in one transaction.
