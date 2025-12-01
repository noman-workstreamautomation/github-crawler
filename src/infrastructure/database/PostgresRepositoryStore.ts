import pg from 'pg';
import format from 'pg-format';
import { IRepositoryStore } from '../../domain/interfaces/IRepositoryStore.js';
import { Repository } from '../../domain/entities/Repository.js';

const { Pool } = pg;

export class PostgresRepositoryStore implements IRepositoryStore {
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async upsertRepositories(repositories: Repository[]): Promise<void> {
    if (repositories.length === 0) return;

    try {
      const values = repositories.map((repo) => [
        repo. databaseId,
        repo.name,
        repo.owner,
        repo.stars,
        repo.createdAt,
        repo.updatedAt,
        repo.lastCrawledAt,
      ]);

      const query = format(
        `
        INSERT INTO repositories (id, name, owner, stars, created_at, updated_at, last_crawled_at)
        VALUES %L
        ON CONFLICT (id) DO UPDATE SET
          stars = EXCLUDED.stars,
          updated_at = EXCLUDED.updated_at,
          last_crawled_at = EXCLUDED.last_crawled_at
        `,
        values
      );

      await this.pool.query(query);
      console.log(`[Database] Upserted ${repositories. length} repositories`);
    } catch (error) {
      console.error('[Database] Error upserting repositories:', error);
      throw error;
    }
  }

  async getRepositoryCount(): Promise<number> {
    try {
      const result = await this.pool.query('SELECT COUNT(*) as count FROM repositories');
      return parseInt(result.rows[0].count, 10);
    } catch (error) {
      console.error('[Database] Error getting repository count:', error);
      throw error;
    }
  }

  async getAllRepositories(): Promise<Repository[]> {
    try {
      const result = await this.pool. query(`
        SELECT id, name, owner, stars, created_at, updated_at, last_crawled_at
        FROM repositories
        ORDER BY stars DESC
      `);

      return result.rows.map((row) => ({
        id: row.id. toString(),
        databaseId: parseInt(row.id, 10),
        name: row.name,
        owner: row.owner,
        stars: row.stars,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        lastCrawledAt: row.last_crawled_at,
      }));
    } catch (error) {
      console.error('[Database] Error getting all repositories:', error);
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
    console.log('[Database] Connection pool closed');
  }
}