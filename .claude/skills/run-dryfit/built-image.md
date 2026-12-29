# Against the built image

The built image, not a dev server, shows what only the build has: a package the server needs at runtime, as the image drops dev dependencies, and what `src/server.ts` does only in production, such as applying migrations and stopping on a signal. CI already checks that it turns healthy on an empty database and with one Home saved, and stops.

With Postgres running (`docker compose up -d --wait`), give the image, its container and its database the ticket's number, as other agents share Docker and Postgres, and delete all three once done:

```sh
docker build -q -t dryfit-<ticket> .
docker exec dryfit-db-1 createdb -U dryfit dryfit_<ticket>
docker run -d --name dryfit-<ticket> -p 127.0.0.1:0:3000 -e SEED_TOKEN=<token> \
  -e DATABASE_URL=postgres://dryfit:dryfit@host.docker.internal:5432/dryfit_<ticket> dryfit-<ticket>
timeout 60 sh -c 'until [ "$(docker inspect -f {{.State.Health.Status}} dryfit-<ticket>)" = healthy ]; do sleep 1; done'
SEED_TOKEN=<token> pnpm seed --to "http://$(docker port dryfit-<ticket> 3000)" # The sample Home.
docker logs dryfit-<ticket>

docker rm -f dryfit-<ticket>
docker exec dryfit-db-1 dropdb -U dryfit dryfit_<ticket>
docker rmi dryfit-<ticket>
```
