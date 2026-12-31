# Against the built image

The built image, not a dev server, shows what only the build has: a package the server needs at runtime, as the image drops dev dependencies, the migrations in `drizzle/`, the volume its database is in, and how it stops on a signal. CI already checks that it turns healthy on an empty volume and, in a second container, with one Home saved there, and stops.

Give the image, its container and its volume the ticket's number, as other agents share Docker, and delete all three once done:

```sh
docker build -q -t dryfit-<ticket> .
docker run -d --name dryfit-<ticket> -p 127.0.0.1:0:3000 -e SEED_TOKEN=<token> -v dryfit-<ticket>:/app/data dryfit-<ticket>
timeout 60 sh -c 'until [ "$(docker inspect -f {{.State.Health.Status}} dryfit-<ticket>)" = healthy ]; do sleep 1; done'
SEED_TOKEN=<token> pnpm seed --to "http://$(docker port dryfit-<ticket> 3000)" # The sample Home.
docker logs dryfit-<ticket>

docker rm -f dryfit-<ticket>
docker volume rm dryfit-<ticket>
docker rmi dryfit-<ticket>
```
