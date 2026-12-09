import postgres from 'postgres'

/** Drops the database the URL names and creates it empty. */
export const recreateDatabase = async (databaseUrl: string): Promise<void> => {
  const url = new URL(databaseUrl)
  const name = url.pathname.slice(1)
  url.pathname = '/postgres'
  const server = postgres(url.href, { onnotice: () => {} })
  try {
    await server`drop database if exists ${server(name)} with (force)`
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ECONNREFUSED') {
      // Exit instead of throwing: the caller would print the driver's stack trace beneath the one line that matters.
      console.error(`Postgres is not reachable on ${url.host}: start it with \`docker compose up -d --wait\``)
      process.exit(1)
    }
    throw error
  }
  await server`create database ${server(name)}`
  await server.end()
}
