import pkg from 'pg';
const { Client } = pkg;

/**
 * Runs database migrations to set up the schema.
 * Idempotent - safe to run multiple times.
 */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });

  try {
    await client.connect();
    console.log('[Migrations] Connected to database');

    await createRepositoriesTable(client);
    await createRepositorySnapshotsTable(client);
    await createIndexes(client);

    console.log('[Migrations] ✅ All migrations completed successfully');
  } catch (error) {
    console.error('[Migrations] ❌ Migration failed:', error);
    throw error;
  } finally {
    await client.end();
  }
}

async function createRepositoriesTable(client: pkg.Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS repositories (
      id BIGINT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      owner VARCHAR(255) NOT NULL,
      stars INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      last_crawled_at TIMESTAMPTZ NOT NULL
    )
  `);
  console.log('[Migrations] ✅ repositories table ready');
}

async function createRepositorySnapshotsTable(client: pkg.Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS repository_snapshots (
      id SERIAL PRIMARY KEY,
      repository_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
      stars INTEGER NOT NULL,
      snapshot_date DATE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(repository_id, snapshot_date)
    )
  `);
  console.log('[Migrations] ✅ repository_snapshots table ready');
}

async function createIndexes(client: pkg.Client): Promise<void> {
  const indexes = [
    {
      name: 'idx_repos_stars',
      query: 'CREATE INDEX IF NOT EXISTS idx_repos_stars ON repositories(stars DESC)',
    },
    {
      name: 'idx_repos_last_crawled',
      query: 'CREATE INDEX IF NOT EXISTS idx_repos_last_crawled ON repositories(last_crawled_at)',
    },
    {
      name: 'idx_repos_owner_name',
      query: 'CREATE INDEX IF NOT EXISTS idx_repos_owner_name ON repositories(owner, name)',
    },
    {
      name: 'idx_snapshots_repo_date',
      query: 'CREATE INDEX IF NOT EXISTS idx_snapshots_repo_date ON repository_snapshots(repository_id, snapshot_date DESC)',
    },
  ];

  for (const index of indexes) {
    await client.query(index.query);
    console.log(`[Migrations] ✅ ${index.name} ready`);
  }
}