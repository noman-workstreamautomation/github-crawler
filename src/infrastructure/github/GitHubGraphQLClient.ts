import { graphql } from '@octokit/graphql';
import { IGitHubClient, GitHubResponse } from '../../domain/interfaces/IGitHubClient.js';
import { Repository } from '../../domain/entities/Repository.js';

interface GraphQLNode {
  id: string;
  databaseId: number;
  name: string;
  owner: { login: string };
  stargazerCount: number;
  createdAt: string;
  updatedAt: string;
}

interface GraphQLResponse {
  search: {
    pageInfo: {
      hasNextPage: boolean;
      endCursor: string | null;
    };
    nodes: GraphQLNode[];
  };
  rateLimit: {
    remaining: number;
    resetAt: string;
  };
}

/**
 * GitHub GraphQL API client implementation.
 * Handles API communication, rate limiting, and retries.
 */
export class GitHubGraphQLClient implements IGitHubClient {
  private readonly client: typeof graphql;
  private readonly maxRetries = 5;
  private readonly rateLimitThreshold = 50;

  constructor(token: string) {
    this. client = graphql. defaults({
      headers: {
        authorization: `token ${token}`,
      },
    });
  }

  async fetchRepositories(cursor?: string): Promise<GitHubResponse> {
    return this.fetchRepositoriesWithQuery('stars:>0', cursor);
  }

  async fetchRepositoriesWithQuery(
    searchQuery: string,
    cursor?: string
  ): Promise<GitHubResponse> {
    const query = this.buildGraphQLQuery();

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const response = await this. executeQuery(query, searchQuery, cursor);
        await this.checkRateLimit(response. rateLimit);
        
        return this.transformResponse(response);
      } catch (error) {
        if (await this.shouldRetry(error, attempt)) {
          await this. waitBeforeRetry(attempt);
          continue;
        }
        throw this.createDetailedError(error, attempt);
      }
    }

    throw new Error('Unexpected: exceeded retry loop without throwing');
  }

  private buildGraphQLQuery(): string {
    return `
      query GetRepositories($searchQuery: String!, $cursor: String) {
        search(query: $searchQuery, type: REPOSITORY, first: 100, after: $cursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...  on Repository {
              id
              databaseId
              name
              owner { login }
              stargazerCount
              createdAt
              updatedAt
            }
          }
        }
        rateLimit {
          remaining
          resetAt
        }
      }
    `;
  }

  private async executeQuery(
    query: string,
    searchQuery: string,
    cursor?: string
  ): Promise<GraphQLResponse> {
    return await this.client<GraphQLResponse>(query, {
      searchQuery,
      cursor: cursor || null,
    });
  }

  private transformResponse(response: GraphQLResponse): GitHubResponse {
    const now = new Date();
    
    const repositories: Repository[] = response.search.nodes
      .filter(node => node. databaseId !== null && node.databaseId !== undefined)
      .map(node => this.mapNodeToRepository(node, now));

    return {
      repositories,
      hasNextPage: response.search.pageInfo.hasNextPage,
      endCursor: response.search.pageInfo. endCursor,
      rateLimit: response.rateLimit,
    };
  }

  private mapNodeToRepository(node: GraphQLNode, crawledAt: Date): Repository {
    return {
      id: node.id,
      databaseId: node.databaseId,
      name: node.name,
      owner: node.owner.login,
      stars: node.stargazerCount,
      createdAt: new Date(node.createdAt),
      updatedAt: new Date(node.updatedAt),
      lastCrawledAt: crawledAt,
    };
  }

  private async checkRateLimit(rateLimit: { remaining: number; resetAt: string }): Promise<void> {
    if (rateLimit.remaining < this.rateLimitThreshold) {
      await this.waitForRateLimitReset(rateLimit);
    }
  }

  private async waitForRateLimitReset(rateLimit: { remaining: number; resetAt: string }): Promise<void> {
    const resetTime = new Date(rateLimit.resetAt);
    const now = new Date();
    const waitTime = resetTime.getTime() - now.getTime() + 1000; // 1s buffer

    if (waitTime > 0) {
      const waitSeconds = Math.round(waitTime / 1000);
      console.log(
        `[GitHub API] Rate limit low (${rateLimit.remaining} remaining). ` +
        `Waiting ${waitSeconds}s until ${resetTime.toISOString()}`
      );
      await this.sleep(waitTime);
    }
  }

  private async shouldRetry(error: any, attempt: number): Promise<boolean> {
    if (this.isRateLimitError(error)) {
      console.log('[GitHub API] Rate limit error detected, waiting 60s.. .');
      await this.sleep(60000);
      return true;
    }

    return attempt < this.maxRetries - 1;
  }

  private isRateLimitError(error: any): boolean {
    return error?. message?.includes('rate limit') ??  false;
  }

  private async waitBeforeRetry(attempt: number): Promise<void> {
    const delay = Math.min(1000 * Math.pow(2, attempt + 1), 30000);
    console.log(
      `[GitHub API] Request failed, retrying in ${delay}ms...  ` +
      `(attempt ${attempt + 1}/${this.maxRetries})`
    );
    await this. sleep(delay);
  }

  private createDetailedError(error: any, attempts: number): Error {
    const message = error?. message ?? 'Unknown error';
    return new Error(
      `GitHub API request failed after ${attempts + 1} attempts: ${message}`
    );
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}