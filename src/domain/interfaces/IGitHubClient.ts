import { Repository } from '../entities/Repository.js';

/**
 * Response structure from GitHub API calls.
 */
export interface GitHubResponse {
  repositories: Repository[];
  hasNextPage: boolean;
  endCursor: string | null;
  rateLimit: {
    remaining: number;
    resetAt: string;
  };
}

/**
 * Interface for GitHub API client.
 * Provides anti-corruption layer between domain and external API.
 */
export interface IGitHubClient {
  /**
   * Fetches repositories using a default query.
   * @param cursor - Optional pagination cursor
   */
  fetchRepositories(cursor?: string): Promise<GitHubResponse>;

  /**
   * Fetches repositories using a custom search query.
   * @param searchQuery - GitHub search query string
   * @param cursor - Optional pagination cursor
   */
  fetchRepositoriesWithQuery?(searchQuery: string, cursor?: string): Promise<GitHubResponse>;
}