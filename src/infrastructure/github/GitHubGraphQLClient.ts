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

export class GitHubGraphQLClient implements IGitHubClient {
  private client: typeof graphql;
  private maxRetries = 5;

  // Time-based sharding to get 100K+ repos
  private timeRanges = this.generateTimeRanges();
  private currentRangeIndex = 0;
  private currentCursor: string | null = null;
  private reposFromCurrentRange = 0;

  constructor(token: string) {
    this.client = graphql.defaults({
      headers: {
        authorization: `token ${token}`,
      },
    });
  }

  private generateTimeRanges(): Array<{ start: string; end: string }> {
    const ranges: Array<{ start: string; end: string }> = [];

    // Generate monthly ranges from 2008 (GitHub founded) to now
    const startYear = 2008;
    const currentYear = new Date().getFullYear();

    for (let year = startYear; year <= currentYear; year++) {
      const monthsInYear = year === currentYear ? new Date().getMonth() + 1 : 12;

      for (let month = 1; month <= monthsInYear; month++) {
        const monthStr = month.toString().padStart(2, '0');
        const nextMonth = month === 12 ? 1 : month + 1;
        const nextYear = month === 12 ? year + 1 : year;
        const nextMonthStr = nextMonth.toString().padStart(2, '0');

        ranges.push({
          start: `${year}-${monthStr}-01`,
          end: `${nextYear}-${nextMonthStr}-01`,
        });
      }
    }

    return ranges;
  }

  async fetchRepositories(cursor?: string): Promise<GitHubResponse> {
    // If we've exhausted all time ranges
    if (this.currentRangeIndex >= this.timeRanges.length) {
      console.log('[GitHub API] All time ranges exhausted');
      return {
        repositories: [],
        hasNextPage: false,
        endCursor: null,
        rateLimit: { remaining: 0, resetAt: new Date().toISOString() },
      };
    }

    const range = this.timeRanges[this.currentRangeIndex];
    const searchQuery = `created:${range.start}..${range.end} stars:>0`;

    const query = `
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

    let attempt = 0;
    while (attempt < this.maxRetries) {
      try {
        const response = await this.client<GraphQLResponse>(query, {
          searchQuery,
          cursor: cursor || null,
        });

        // Check rate limit and wait if necessary
        if (response.rateLimit.remaining < 100) {
          await this.handleRateLimit(response.rateLimit);
        }

        const now = new Date();
        const repositories: Repository[] = response.search.nodes
          .filter(node => node.databaseId)
          .map((node) => ({
            id: node.id,
            databaseId: node.databaseId,
            name: node.name,
            owner: node.owner.login,
            stars: node.stargazerCount,
            createdAt: new Date(node.createdAt),
            updatedAt: new Date(node.updatedAt),
            lastCrawledAt: now,
          }));

        this.reposFromCurrentRange += repositories.length;

        let hasNextPage = response.search.pageInfo.hasNextPage;
        let endCursor = response.search.pageInfo.endCursor;

        // If no more pages in current range OR hit 1000 limit, move to next range
        if (!hasNextPage || this.reposFromCurrentRange >= 1000) {
          if (this.reposFromCurrentRange >= 1000) {
            console.log(`[GitHub API] Hit 1000 result limit for range ${range.start}..${range.end}`);
          }

          this.currentRangeIndex++;
          this.reposFromCurrentRange = 0;

          if (this.currentRangeIndex < this.timeRanges.length) {
            const nextRange = this.timeRanges[this.currentRangeIndex];
            console.log(`[GitHub API] Switching to next time range: ${nextRange.start}..${nextRange.end}`);
            hasNextPage = true;
            endCursor = null;
          }
        }

        console.log(
          `[GitHub API] Fetched ${repositories.length} repos | Range: ${range.start}..${range.end} | Total from range: ${this.reposFromCurrentRange} | Rate limit: ${response.rateLimit.remaining}`
        );

        return {
          repositories,
          hasNextPage,
          endCursor,
          rateLimit: response.rateLimit,
        };
      } catch (error: any) {
        attempt++;

        if (error.message && error.message.includes('rate limit')) {
          console.log('[GitHub API] Rate limit error, waiting.. .');
          await this.sleep(60000);
          continue;
        }

        if (attempt >= this.maxRetries) {
          console.error(`[GitHub API] Failed after ${this.maxRetries} attempts for range ${range.start}..${range.end}`);
          // Skip this range and move to next
          this.currentRangeIndex++;
          this.reposFromCurrentRange = 0;
          return {
            repositories: [],
            hasNextPage: this.currentRangeIndex < this.timeRanges.length,
            endCursor: null,
            rateLimit: { remaining: 0, resetAt: new Date().toISOString() },
          };
        }

        const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
        console.log(`[GitHub API] Error, retrying in ${delay}ms...  (attempt ${attempt}/${this.maxRetries})`);
        console.log(`[GitHub API] Error details: ${error.message || error}`);
        await this.sleep(delay);
      }
    }

    throw new Error('Unexpected error in fetchRepositories');
  }

  private async handleRateLimit(rateLimit: { remaining: number; resetAt: string }): Promise<void> {
    const resetTime = new Date(rateLimit.resetAt);
    const now = new Date();
    const waitTime = resetTime.getTime() - now.getTime() + 1000;

    if (waitTime > 0) {
      console.log(
        `[GitHub API] Rate limit low (${rateLimit.remaining} remaining).  Waiting ${Math.round(waitTime / 1000)}s until ${resetTime.toISOString()}`
      );
      await this.sleep(waitTime);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}