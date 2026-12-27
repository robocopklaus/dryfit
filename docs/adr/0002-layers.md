# Group code by layer: a client-safe domain and a server-only database

Until now the coding standards grouped code by module, and the home module held everything about a **Home**: the schemas and criteria that say what a valid **Home**, **Storey** and **Room** are, the tables, the queries and the database connection. A page that works out in the browser what it shows, such as a **Room**'s surfaces or where a **Door**'s **Leaf** lies, needs the model, but importing it from that module would also pull in the database driver and credentials. We therefore split the code along the line between what may run in the browser and what may only run on the server:

- The **domain layer** in `src/domain/` holds the model in **Glossary** terms, mainly Zod schemas, and is safe on client and server. Its `index.ts` is its only public interface.
- The **database layer** holds the connection, the queries and the step that turns rows into domain objects in `src/lib/db.server.ts`, and the tables in `src/lib/tables.server.ts`. The tables live apart because drizzle-kit loads them with a CommonJS loader, which cannot open a connection through the ESM-only Postgres driver.

## The client-safety boundary

A file that may only run on the server carries `.server.` in its name. TanStack Start's import protection denies such files, and the framework's server entry, to client code: a warning in dev, a build error otherwise. The import protection does not look at packages, so a lint override on `src/domain/` and the geometry library in `src/lib/geometry/` also forbids the ORM, the Postgres driver, Node built-ins, the framework's server entry and server-only files. The domain layer imports nothing else from outside its folder but the geometry library, and that only through its `index.ts`; the geometry library names no **Glossary** term and imports nothing from the domain layer, so the dependency points one way. Tests in `src/domain/` run only in Node, so they may also use Node built-ins and the sample data in `scripts/`, but still nothing that needs a database. Tests in `src/lib/geometry/` may also use Node built-ins.

## Entities and value objects

**Home**, **Storey**, **Room**, **Furnishing** and **Product** are entities. The database gives each a new id with every seed, and from one seed to the next an entity is recognised by its **Name**. Only what is saved has an id, so the schemas reject one in a **Home**'s file. Every part of a **Room** but its **Furnishings**, such as its **Footprint** or a **Fixture**, is a value object without an id: it has no identity outside its **Room**. A **Piece** is likewise a value object of its **Furnishing**, naming its **Product** by **Name**.

## Validation on save only

Zod runs where input is untrusted: a **Home** is validated before `saveHome`, which does not validate it again. With `pnpm seed --to` both sides validate it, as a DryFit does not trust the sender. Loading only reshapes rows into domain objects, so a **Room** saved under an older, looser criterion still loads after the criterion is tightened, and loading never pays for the geometric criteria.

## Considered Options

- **Group by module**, as the coding standards required until now: one folder per **Glossary** term holding its schemas, tables and queries. Every module would mix client-safe and server-only code, so the boundary would run through each module rather than between two folders, and a client import of a module's interface would still reach its database code.
- **Generate the domain schemas from the tables** with the ORM's Zod integration: the domain then has to follow the table layout, while a **Room** keeps its geometry in one JSON column and its criteria span several of its parts.
- **Validate again on load**: a tightened criterion would make saved **Rooms** fail to load.
