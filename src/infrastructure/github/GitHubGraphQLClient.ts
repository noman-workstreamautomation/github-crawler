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

  constructor(token: string) {
    this.client = graphql.defaults({
      headers: {
        authorization: `token ${token}`,
      },
    });
  }

  async fetchRepositories(cursor?: string): Promise<GitHubResponse> {
    const query = `
      query GetRepositories($cursor: String) {
        search(query: "stars:>1", type: REPOSITORY, first: 100, after: $cursor) {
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
          cursor: cursor || null,
        });

        // Check rate limit and wait if necessary
        if (response.rateLimit.remaining < 100) {
          await this.handleRateLimit(response.rateLimit);
        }

        const now = new Date();
        const repositories: Repository[] = response.search.nodes.map((node) => ({
          id: node. id,
          databaseId: node.databaseId,
          name: node.name,
          owner: node.owner.login,
          stars: node.stargazerCount,
          createdAt: new Date(node.createdAt),
          updatedAt: new Date(node.updatedAt),
          lastCrawledAt: now,
        }));

        console.log(
          `[GitHub API] Fetched ${repositories.length} repos | Rate limit remaining: ${response.rateLimit. remaining}`
        );

        return {
          repositories,
          hasNextPage: response.search.pageInfo. hasNextPage,
          endCursor: response.search.pageInfo.endCursor,
          rateLimit: response.rateLimit,
        };
      } catch (error) {
        attempt++;
        if (attempt >= this.maxRetries) {
          throw new Error(`Failed after ${this.maxRetries} attempts: ${error}`);
        }

        const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
        console.log(`[GitHub API] Error, retrying in ${delay}ms...  (attempt ${attempt}/${this. maxRetries})`);
        await this.sleep(delay);
      }
    }

    throw new Error('Unexpected error in fetchRepositories');
  }

  private async handleRateLimit(rateLimit: { remaining: number; resetAt: string }): Promise<void> {
    const resetTime = new Date(rateLimit. resetAt);
    const now = new Date();
    const waitTime = resetTime.getTime() - now.getTime() + 1000; // Add 1 second buffer

    if (waitTime > 0) {
      console.log(
        `[GitHub API] Rate limit low (${rateLimit.remaining} remaining). Waiting ${Math.round(waitTime / 1000)}s until ${resetTime.toISOString()}`
      );
      await this.sleep(waitTime);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}