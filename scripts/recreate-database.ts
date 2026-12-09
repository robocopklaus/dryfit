import postgres from 'postgres'

/** Runs the statement on the server the URL names, outside the database the URL names, with that database's name. */
const onServer = async (
  databaseUrl: string,
  statement: (server: postgres.Sql, name: string) => Promise<unknown>
): Promise<void> => {
  const url = new URL(databaseUrl)
  const name = url.pathname.slice(1)
  url.pathname = '/postgres'
  const server = postgres(url.href, { onnotice: () => {} })
  try {
    await statement(server, name)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ECONNREFUSED') {
      // Exit instead of throwing: the caller would print the driver's stack trace beneath the one line that matters.
      console.error(`Postgres is not reachable on ${url.host}: start it with \`docker compose up -d --wait\``)
      process.exit(1)
    }
    throw error
  } finally {
    await server.end()
  }
}

/** Drops the database the URL names, if there is one. */
export const dropDatabase = (databaseUrl: string): Promise<void> =>
  onServer(databaseUrl, (server, name) => server`drop database if exists ${server(name)} with (force)`)

/** Drops the database the URL names and creates it empty. */
export const recreateDatabase = async (databaseUrl: string): Promise<void> => {
  await dropDatabase(databaseUrl)
  await onServer(databaseUrl, (server, name) => server`create database ${server(name)}`)
}
