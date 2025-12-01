import dotenv from 'dotenv';
import { GitHubGraphQLClient } from './infrastructure/github/GitHubGraphQLClient.js';
import { PostgresRepositoryStore } from './infrastructure/database/PostgresRepositoryStore.js';
import { CrawlStarsUseCase } from './application/usecases/CrawlStarsUseCase.js';
import { logError } from './presentation/cli.js';

dotenv.config();

async function main() {
  // Validate environment variables
  const databaseUrl = process.env.DATABASE_URL;
  const githubToken = process.env. GITHUB_TOKEN;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  if (!githubToken) {
    throw new Error('GITHUB_TOKEN environment variable is required');
  }

  // Initialize dependencies
  const githubClient = new GitHubGraphQLClient(githubToken);
  const repositoryStore = new PostgresRepositoryStore(databaseUrl);

  try {
    // Execute crawl
    const crawlUseCase = new CrawlStarsUseCase(githubClient, repositoryStore);
    await crawlUseCase.execute(100000);
  } catch (error) {
    logError(error);
    process.exit(1);
  } finally {
    await repositoryStore.close();
  }
}

main();