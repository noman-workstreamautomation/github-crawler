import { IGitHubClient } from '../../domain/interfaces/IGitHubClient.js';
import { IRepositoryStore } from '../../domain/interfaces/IRepositoryStore.js';

export class CrawlStarsUseCase {
  constructor(
    private githubClient: IGitHubClient,
    private repositoryStore: IRepositoryStore
  ) {}

  async execute(targetCount: number = 100000): Promise<void> {
    console.log(`\n🚀 Starting crawl for ${targetCount} repositories.. .\n`);
    
    const startTime = Date.now();
    let totalFetched = 0;
    let cursor: string | undefined = undefined;
    let hasNextPage = true;

    try {
      while (hasNextPage && totalFetched < targetCount) {
        const response = await this.githubClient.fetchRepositories(cursor);
        
        if (response.repositories.length === 0) {
          console.log('\n⚠️ No more repositories available');
          break;
        }

        // Store repositories immediately
        await this.repositoryStore.upsertRepositories(response.repositories);
        
        totalFetched += response.repositories. length;
        hasNextPage = response.hasNextPage;
        cursor = response.endCursor || undefined;

        // Log progress every 1000 repos
        if (totalFetched % 1000 === 0 || totalFetched >= targetCount) {
          const progress = ((totalFetched / targetCount) * 100).toFixed(1);
          console.log(`📊 Progress: ${totalFetched. toLocaleString()} / ${targetCount.toLocaleString()} (${progress}%)`);
        }

        // Stop if we've reached the target
        if (totalFetched >= targetCount) {
          console.log(`\n✅ Target reached!  Stopping crawl. `);
          break;
        }
      }

      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      const dbCount = await this.repositoryStore.getRepositoryCount();

      console.log(`\n${'='.repeat(60)}`);
      console.log(`✅ Crawl completed successfully! `);
      console.log(`${'='.repeat(60)}`);
      console.log(`📈 Total repositories fetched: ${totalFetched.toLocaleString()}`);
      console.log(`💾 Total repositories in database: ${dbCount.toLocaleString()}`);
      console.log(`⏱️  Duration: ${duration}s (${(parseFloat(duration) / 60).toFixed(1)} minutes)`);
      console.log(`⚡ Throughput: ${(totalFetched / parseFloat(duration)).toFixed(0)} repos/second`);
      console.log(`${'='.repeat(60)}\n`);
    } catch (error) {
      console.error('\n❌ Crawl failed:', error);
      throw error;
    }
  }
}