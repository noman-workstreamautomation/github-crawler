import { Repository } from '../entities/Repository.js';

export interface GitHubResponse {
  repositories: Repository[];
  hasNextPage: boolean;
  endCursor: string | null;
  rateLimit: {
    remaining: number;
    resetAt: string;
  };
}

export interface IGitHubClient {
  fetchRepositories(cursor?: string): Promise<GitHubResponse>;
}