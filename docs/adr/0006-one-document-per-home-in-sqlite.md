# Save a Home as one document in a SQLite file

A **Home** is only ever saved and loaded whole: nothing queries a **Room** or a **Product** on its own. Yet five Postgres tables held it, so a new field of a **Room** touched the schema, a table, a migration and the code that took a **Home** apart and put it together again, and to run DryFit meant to run a database server too.

DryFit now saves the **Home** as one JSON document, as validated, beside it the bytes of its **Products**' models, in two tables of a SQLite file, through Node's built-in `node:sqlite`. `savedHomeOf` in the domain layer makes of the document what the pages show, so a change to it takes effect without a new seed.

## Considered Options

- **Postgres**, with the document in a `jsonb` column, keeps a server for two tables.
- **Drizzle on SQLite** gives too little for two tables and six plain statements: a **Home** is a single document, whose type comes from its Zod schema, and there are no migrations left to generate. The price is that a typo in the SQL shows only in the tests. It is worth another look once something queries a part of a **Home** on its own, or more tables come.
- **Plain files**, one for the document and one for each model, need code of our own to replace a **Home** and its models in one step, which a transaction does.

## Consequences

- Node calls `node:sqlite` a release candidate, so an update of Node may change it.
- A row comes without a type, so a Zod schema for each query checks its columns, not the **Home** in it.
- The database is a file on the machine DryFit runs on: in the image `/app/data` is a volume for it.
- There are no migrations: ADR 0002 says what a change to the document's shape has to do.
