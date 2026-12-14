# Routely database

The active schema is maintained in `../backend/src/main/resources/schema.sql` and initialized by Spring Boot at startup. It creates the 16 application tables and indexes for SQLite development and PostgreSQL deployments. Existing PostgreSQL installations should be backed up before switching runtimes; the Java startup migration normalizes legacy timestamp and JSON columns but does not import a separate SQLite database.

The previous FastAPI/Alembic migration files have been removed from the active project because the Java backend does not invoke Alembic. For production upgrades, review the Java schema changes and take a verified database backup before deployment.
