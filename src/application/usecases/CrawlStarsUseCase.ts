import { IGitHubClient } from '../../domain/interfaces/IGitHubClient.js';
import { IRepositoryStore } from '../../domain/interfaces/IRepositoryStore.js';
import { GitHubGraphQLClient } from '../../infrastructure/github/GitHubGraphQLClient.js';

interface TimeRange {
  start: string;
  end: string;
}

interface RangeState {
  range: TimeRange;
  cursor: string | null;
  repoCount: number;
  exhausted: boolean;
}

interface CrawlMetrics {
  totalFetched: number;
  apiCallCount: number;
  totalApiTime: number;
  totalDbTime: number;
  startTime: number;
}

/**
 * Use case for crawling GitHub repository star counts.
 * Orchestrates parallel API calls and database storage.
 */
export class CrawlStarsUseCase {
  private static readonly PARALLEL_REQUESTS = 10;
  private static readonly MAX_RESULTS_PER_RANGE = 1000; // GitHub search API limit
  private static readonly PROGRESS_LOG_INTERVAL = 1000;

  constructor(
    private readonly githubClient: IGitHubClient,
    private readonly repositoryStore: IRepositoryStore
  ) {}

  async execute(targetCount: number = 100000): Promise<void> {
    console.log(`\n🚀 Starting parallel crawl for ${targetCount. toLocaleString()} repositories.. .\n`);

    const metrics = this.initializeMetrics();
    const rangeStates = this.initializeRangeStates();
    let activeRangeIndex = 0;

    try {
      while (metrics.totalFetched < targetCount) {
        const activeRanges = this.getActiveRanges(rangeStates, activeRangeIndex);

        if (activeRanges.length === 0) {
          console. log('\n⚠️  All time ranges exhausted');
          break;
        }

        await this.processBatch(activeRanges, metrics);

        activeRangeIndex = this.updateActiveRangeIndex(rangeStates, activeRangeIndex);
        this.logProgress(metrics, targetCount, activeRanges.length);

        if (metrics.totalFetched >= targetCount) {
          console.log(`\n✅ Target reached! Stopping crawl. `);
          break;
        }
      }

      await this.logFinalStats(metrics, targetCount);
    } catch (error) {
      console.error('\n❌ Crawl failed:', error);
      throw error;
    }
  }

  private initializeMetrics(): CrawlMetrics {
    return {
      totalFetched: 0,
      apiCallCount: 0,
      totalApiTime: 0,
      totalDbTime: 0,
      startTime: Date.now(),
    };
  }

  private initializeRangeStates(): RangeState[] {
    const timeRanges = this.generateTimeRanges();
    return timeRanges.map(range => ({
      range,
      cursor: null,
      repoCount: 0,
      exhausted: false,
    }));
  }

  private getActiveRanges(rangeStates: RangeState[], startIndex: number): RangeState[] {
    return rangeStates
      .slice(startIndex)
      .filter(state => !state.exhausted)
      .slice(0, CrawlStarsUseCase. PARALLEL_REQUESTS);
  }

  private async processBatch(activeRanges: RangeState[], metrics: CrawlMetrics): Promise<void> {
    const promises = activeRanges.map(rangeState => 
      this.fetchFromRange(rangeState, metrics)
    );

    const results = await Promise.all(promises);

    const dbStart = Date.now();
    await this.storeResults(results, metrics);
    metrics.totalDbTime += Date.now() - dbStart;

    this.updateRangeStates(results);
  }

  private async fetchFromRange(rangeState: RangeState, metrics: CrawlMetrics) {
    const searchQuery = `created:${rangeState.range.start}..${rangeState.range. end} stars:>0`;
    const apiStart = Date.now();

    try {
      const response = await (this.githubClient as GitHubGraphQLClient)
        .fetchRepositoriesWithQuery(searchQuery, rangeState.cursor || undefined);

      metrics.totalApiTime += Date.now() - apiStart;
      metrics.apiCallCount++;

      return { response, rangeState, error: null };
    } catch (error) {
      metrics.totalApiTime += Date.now() - apiStart;
      metrics.apiCallCount++;

      console.error(`[Error] Range ${rangeState.range.start}:`, error);
      return { response: null, rangeState, error };
    }
  }

  private async storeResults(results: any[], metrics: CrawlMetrics): Promise<void> {
    for (const result of results) {
      if (! result.response || result.error) continue;

      const { repositories } = result.response;
      if (repositories.length > 0) {
        await this.repositoryStore.upsertRepositories(repositories);
        metrics.totalFetched += repositories.length;
        result.rangeState.repoCount += repositories.length;
      }
    }
  }

  private updateRangeStates(results: any[]): void {
    for (const result of results) {
      if (result.error) {
        result.rangeState.exhausted = true;
        continue;
      }

      if (! result.response) continue;

      const { response, rangeState } = result;
      const hitLimit = rangeState.repoCount >= CrawlStarsUseCase. MAX_RESULTS_PER_RANGE;

      if (response.hasNextPage && !hitLimit) {
        rangeState.cursor = response.endCursor;
      } else {
        rangeState.exhausted = true;
        if (hitLimit) {
          console.log(`[Range Complete] ${rangeState.range.start}: Hit 1000 result limit`);
        }
      }
    }
  }

  private updateActiveRangeIndex(rangeStates: RangeState[], currentIndex: number): number {
    let index = currentIndex;
    while (index < rangeStates. length && rangeStates[index].exhausted) {
      index++;
    }
    return index;
  }

  private logProgress(metrics: CrawlMetrics, targetCount: number, activeRanges: number): void {
    const progress = ((metrics.totalFetched / targetCount) * 100).toFixed(1);
    const elapsed = (Date.now() - metrics.startTime) / 1000;
    const throughput = Math.round(metrics.totalFetched / elapsed);
    const eta = Math.round((elapsed / metrics.totalFetched) * (targetCount - metrics.totalFetched));

    console.log(
      `📊 Progress: ${metrics.totalFetched.toLocaleString()}/${targetCount.toLocaleString()} ` +
      `(${progress}%) | ${throughput} repos/s | ETA: ${eta}s | Active: ${activeRanges}`
    );
  }

  private async logFinalStats(metrics: CrawlMetrics, targetCount: number): Promise<void> {
    const duration = (Date.now() - metrics.startTime) / 1000;
    const dbCount = await this.repositoryStore. getRepositoryCount();
    const avgApiTime = Math.round(metrics.totalApiTime / metrics.apiCallCount);
    const avgDbTime = Math. round(metrics.totalDbTime / metrics.apiCallCount);
    const throughput = Math.round(metrics. totalFetched / duration);

    console.log(`\n${'='.repeat(60)}`);
    console.log(`✅ Crawl completed successfully! `);
    console.log(`${'='.repeat(60)}`);
    console.log(`📈 Total repositories fetched: ${metrics.totalFetched.toLocaleString()}`);
    console.log(`💾 Total repositories in database: ${dbCount.toLocaleString()}`);
    console.log(`🔌 Total API calls: ${metrics. apiCallCount.toLocaleString()}`);
    console.log(`⏱️  Total duration: ${duration.toFixed(1)}s (${(duration / 60).toFixed(1)} minutes)`);
    console.log(`⚡ Throughput: ${throughput} repos/second`);
    console.log(`📡 Avg API time: ${avgApiTime}ms`);
    console. log(`💽 Avg DB time: ${avgDbTime}ms`);
    console.log(`${'='.repeat(60)}\n`);
  }

  private generateTimeRanges(): TimeRange[] {
    const ranges: TimeRange[] = [];
    const startYear = 2008; // GitHub founded in 2008
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;

    for (let year = startYear; year <= currentYear; year++) {
      const monthsInYear = year === currentYear ? currentMonth : 12;

      for (let month = 1; month <= monthsInYear; month++) {
        const start = this.formatDate(year, month);
        const end = this.formatDate(... this.getNextMonth(year, month));

        ranges.push({ start, end });
      }
    }

    return ranges;
  }

  private getNextMonth(year: number, month: number): [number, number] {
    return month === 12 ? [year + 1, 1] : [year, month + 1];
  }

  private formatDate(year: number, month: number): string {
    const monthStr = month. toString().padStart(2, '0');
    return `${year}-${monthStr}-01`;
  }
}