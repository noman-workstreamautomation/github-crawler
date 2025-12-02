import dotenv from 'dotenv';
import { GitHubGraphQLClient } from './infrastructure/github/GitHubGraphQLClient.js';
import { PostgresRepositoryStore } from './infrastructure/database/PostgresRepositoryStore.js';
import { CrawlStarsUseCase } from './application/usecases/CrawlStarsUseCase.js';
import { logError } from './presentation/cli.js';

dotenv.config();

/**
 * Main entry point for the GitHub crawler application.
 */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const githubToken = process.env.GITHUB_TOKEN;

  validateEnvironment(databaseUrl, githubToken);

  const githubClient = new GitHubGraphQLClient(githubToken!);
  const repositoryStore = new PostgresRepositoryStore(databaseUrl!);

  try {
    const crawlUseCase = new CrawlStarsUseCase(githubClient, repositoryStore);
    await crawlUseCase.execute(100000);
  } catch (error) {
    logError(error);
    process.exit(1);
  } finally {
    await repositoryStore.close();
  }
}

function validateEnvironment(
  databaseUrl: string | undefined,
  githubToken: string | undefined
): void {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  if (!githubToken) {
    throw new Error('GITHUB_TOKEN environment variable is required');
  }
}

main();