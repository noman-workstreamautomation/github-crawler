import { Repository } from '../entities/Repository.js';

export interface IRepositoryStore {
  upsertRepositories(repositories: Repository[]): Promise<void>;
  getRepositoryCount(): Promise<number>;
  getAllRepositories(): Promise<Repository[]>;
  close(): Promise<void>;
}