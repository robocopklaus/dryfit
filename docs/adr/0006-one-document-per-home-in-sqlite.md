# Save a Home as one document in a SQLite file

A **Home** is only ever saved and loaded whole: nothing queries a **Room** or a **Product** on its own. Yet five Postgres tables held it, so a new field of a **Room** touched the schema, a table, a migration and the code that took a **Home** apart and put it together again, and to run DryFit meant to run a database server too.

DryFit now saves the **Home** as one JSON document, as validated, beside it the bytes of its **Products**' models, in two tables of a SQLite file, through Drizzle on Node's built-in `node:sqlite`. `savedHomeOf` in the domain layer makes of the document what the pages show, so a change to it takes effect without a new seed.

## Considered Options

- **Postgres**, with the document in a `jsonb` column, keeps a server for two tables.
- **Plain SQL without Drizzle**, as DryFit had it for a day: with two tables and six statements it was the smaller code. But it had no way to change a table, as `create table if not exists` leaves an existing one as it is, nor a place for the code that converts saved documents, and a typo in the SQL showed only in the tests.
- **`better-sqlite3`**, which the stable Drizzle supports, unlike `node:sqlite`: a native module, while `node:sqlite` comes with Node. Drizzle's `sqlite-proxy` can run on that one, but makes each load and save asynchronous.
- **Plain files**, one for the document and one for each model, need code of our own to replace a **Home** and its models in one step, which a transaction does.

## Consequences

- Node calls `node:sqlite` a release candidate, so an update of Node may change it.
- Only the release candidate of Drizzle 1.0 supports `node:sqlite`, so its version is pinned, and an update may change it.
- DryFit applies the pending migrations in `drizzle/` whenever it opens the file. A lock on a second file beside it, such as `dryfit.db-lock`, lets one process at a time do so: Drizzle reads which ones are pending before its transaction, so two would both apply one. The others wait up to 5 s, then fail.
- Drizzle sees a change to a table, not one to the document: ADR 0002 says what that has to do.
- Drizzle knows no `strict` table, so each migration that creates one, also to build it anew, gets `STRICT` by hand.
- Foreign keys are off while migrations run, as building the table of the **Homes** anew would otherwise delete every model.
- The database is a file on the machine DryFit runs on: in the image `/app/data` is a volume for it.
