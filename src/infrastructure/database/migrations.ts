import pg from 'pg';

const { Pool } = pg;

export async function runMigrations(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    console.log('[Migrations] Running database migrations...');

    // Create repositories table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS repositories (
        id BIGINT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        owner VARCHAR(255) NOT NULL,
        stars INTEGER NOT NULL,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        last_crawled_at TIMESTAMPTZ NOT NULL
      );
    `);

    // Create indexes
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_repos_stars ON repositories(stars DESC);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_repos_last_crawled ON repositories(last_crawled_at);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_repos_owner_name ON repositories(owner, name);
    `);

    // Create snapshots table for future extensibility
    await pool.query(`
      CREATE TABLE IF NOT EXISTS repository_snapshots (
        id SERIAL PRIMARY KEY,
        repository_id BIGINT REFERENCES repositories(id),
        stars INTEGER NOT NULL,
        snapshot_date DATE NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(repository_id, snapshot_date)
      );
    `);

    console.log('[Migrations] ✅ Migrations completed successfully');
  } catch (error) {
    console.error('[Migrations] ❌ Migration failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}