# Colocate code outside the layers where it is used

ADR 0002 groups the domain and the database by layer, as there the path draws the line between what may run in the browser and what may not. Routes and components have no such line, so their code lives where it is used, as the Colocation section of `CODING_STANDARDS.md` sets out: in the nearest directory of the route tree that holds every file using it now, moving as they come and go, or in `src/components/` where that directory is `src/routes/`. What one page alone needs is then read, changed and deleted with that page, and a component's place says which pages use it. Files beside a route start with `-`, TanStack Router's default `routeFileIgnorePrefix`, which keeps them out of the route tree, and a route becomes a directory only once something lives beside it, as TanStack Router lets flat and directory routes mix. A lint rule reports a reference to such a file from outside its directory, and a test reports a file that lies higher than the files using it need, or that nothing uses: where code lies can be read off the imports, so a check holds it rather than review. `src/domain/`, `src/lib/` and `src/components/ui/`, where shadcn's CLI writes, keep their places.

## Considered Options

- **One `src/components/` for all components**, as until now: a component did not say which pages use it, and nothing moved one down when it lost all users but one.
- **A `-components/` folder at each level**, as TanStack Router's docs show: a level holds one to three files, and a folder per kind of file groups by kind again.
- **Colocate the domain layer too**: it would undo the boundary ADR 0002 draws by path.
- **Bind only new and touched code**: with six components, moving them all cost less than a standard that says where it does not hold yet.
