import pkg from 'pg';
const { Pool } = pkg;
import format from 'pg-format';
import { IRepositoryStore } from '../../domain/interfaces/IRepositoryStore.js';
import { Repository } from '../../domain/entities/Repository.js';

/**
 * PostgreSQL implementation of repository storage.
 * Uses connection pooling and batch operations for efficiency.
 */
export class PostgresRepositoryStore implements IRepositoryStore {
  private readonly pool: pkg.Pool;
  private readonly batchSize = 500;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 20, // Connection pool size
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });
  }

  async upsertRepositories(repositories: Repository[]): Promise<void> {
    if (repositories.length === 0) {
      return;
    }

    // Process in batches to avoid query size limits
    for (let i = 0; i < repositories.length; i += this.batchSize) {
      const batch = repositories.slice(i, i + this.batchSize);
      await this.upsertBatch(batch);
    }
  }

  private async upsertBatch(batch: Repository[]): Promise<void> {
    const values = batch.map(repo => [
      repo.databaseId,
      repo.name,
      repo.owner,
      repo.stars,
      repo.createdAt,
      repo.updatedAt,
      repo.lastCrawledAt,
    ]);

    const query = format(
      `
      INSERT INTO repositories (
        id, name, owner, stars, created_at, updated_at, last_crawled_at
      )
      VALUES %L
      ON CONFLICT (id) DO UPDATE SET
        stars = EXCLUDED.stars,
        updated_at = EXCLUDED.updated_at,
        last_crawled_at = EXCLUDED.last_crawled_at
      `,
      values
    );

    try {
      await this.pool.query(query);
    } catch (error) {
      console.error(`[Database] Failed to upsert batch of ${batch.length} repositories:`, error);
      throw error;
    }
  }

  async getAllRepositories(): Promise<Repository[]> {
    const result = await this.pool.query<{
      id: number;
      name: string;
      owner: string;
      stars: number;
      created_at: Date;
      updated_at: Date;
      last_crawled_at: Date;
    }>(`
      SELECT id, name, owner, stars, created_at, updated_at, last_crawled_at
      FROM repositories
      ORDER BY stars DESC
    `);

    return result.rows.map(row => ({
      id: row.id.toString(),
      databaseId: row.id,
      name: row.name,
      owner: row.owner,
      stars: row.stars,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      lastCrawledAt: new Date(row.last_crawled_at),
    }));
  }

  async getRepositoryCount(): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*) as count FROM repositories'
    );
    return parseInt(result.rows[0].count, 10);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}