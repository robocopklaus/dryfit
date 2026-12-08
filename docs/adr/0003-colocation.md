# Colocate code outside the layers where it is used

ADR 0002 groups the domain and the database by layer, as there the path draws the line between what may run in the browser and what may not. Routes and components have no such line, so their code lives where it is used: what one page alone needs is read, changed and deleted with that page. A component starts inline in the route file that uses it. When a second route uses it, or the route outgrows `max-lines`, it moves into a file beside the route, at the nearest common ancestor of the routes that use it now. It moves up when a route joins them and down when one leaves. Where that ancestor is the root of the routes, it lives in `src/components/`, and a component there counts as the root for what it uses. Tests move with their code and never count as users.

A file or folder beside a route starts with `-`, TanStack Router's default `routeFileIgnorePrefix`, which keeps it out of the route tree. `dryfit/colocated-import` reports an import of one from outside its own directory, the one way code can sit too low; code that sits too high is left to review. A route stays a dotted file, such as `homes.$homeId.tsx`, until something lives beside it, then becomes a directory, such as `homes.$homeId.storeys.$storeyId/`, as TanStack Router lets flat and directory routes mix.

`src/domain/`, `src/lib/` and `src/components/ui/`, where shadcn's CLI writes, keep their places.

## Considered Options

- **One `src/components/` for all components**, as until now: a component did not say which pages use it, and nothing moved one down when it lost all users but one.
- **A `-components/` folder at each level**, as TanStack Router's docs show: a level holds one to three files, and a folder per kind of file groups by kind again.
- **Colocate the domain layer too**: it would undo the boundary ADR 0002 draws by path.
- **Bind only new and touched code**: with six components, moving them all cost less than a standard that says where it does not hold yet.
