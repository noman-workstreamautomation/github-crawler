import { Repository } from '../entities/Repository.js';

/**
 * Interface for repository persistence. 
 * Provides anti-corruption layer between domain and database.
 */
export interface IRepositoryStore {
  /**
   * Inserts or updates repositories in the database.
   * Uses UPSERT for idempotency.
   * @param repositories - Array of repositories to store
   */
  upsertRepositories(repositories: Repository[]): Promise<void>;

  /**
   * Retrieves all repositories from the database.
   */
  getAllRepositories(): Promise<Repository[]>;

  /**
   * Gets the total count of repositories in the database.
   */
  getRepositoryCount(): Promise<number>;

  /**
   * Closes database connections.
   */
  close(): Promise<void>;
}