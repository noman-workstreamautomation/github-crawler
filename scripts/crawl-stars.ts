import dotenv from 'dotenv';
import { GitHubGraphQLClient } from '../src/infrastructure/github/GitHubGraphQLClient.js';
import { PostgresRepositoryStore } from '../src/infrastructure/database/PostgresRepositoryStore.js';
import { CrawlStarsUseCase } from '../src/application/usecases/CrawlStarsUseCase.js';
import { logError } from '../src/presentation/cli.js';

dotenv.config();

async function main() {
  // Validate environment variables
  const databaseUrl = process.env.DATABASE_URL;
  const githubToken = process.env.GITHUB_TOKEN;

  if (! databaseUrl) {
    console.error('❌ DATABASE_URL environment variable is required');
    process.exit(1);
  }

  if (!githubToken) {
    console.error('❌ GITHUB_TOKEN environment variable is required');
    process. exit(1);
  }

  console.log('🚀 GitHub Repository Crawler');
  console.log('═'.repeat(60));
  console.log(`📅 Started at: ${new Date().toISOString()}`);
  console.log('═'.repeat(60) + '\n');

  // Initialize dependencies
  const githubClient = new GitHubGraphQLClient(githubToken);
  const repositoryStore = new PostgresRepositoryStore(databaseUrl);

  try {
    // Execute crawl
    const crawlUseCase = new CrawlStarsUseCase(githubClient, repositoryStore);
    await crawlUseCase.execute(100000);
    
    process.exit(0);
  } catch (error) {
    logError(error);
    process. exit(1);
  } finally {
    await repositoryStore. close();
  }
}

main();