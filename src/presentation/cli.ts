/**
 * CLI utility functions for logging and formatting.
 */

export function logWithTimestamp(message: string): void {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

export function logProgress(current: number, total: number): void {
  const percentage = ((current / total) * 100).toFixed(2);
  logWithTimestamp(`Progress: ${current.toLocaleString()}/${total.toLocaleString()} (${percentage}%)`);
}

export function logError(error: unknown): void {
  if (error instanceof Error) {
    console.error(`\n❌ Error: ${error.message}`);
    if (error.stack) {
      console.error(`\nStack trace:\n${error.stack}`);
    }
  } else {
    console.error(`\n❌ Unknown error:`, error);
  }
}

export function logStats(stats: Record<string, string | number>): void {
  console.log('\n📊 Statistics:');
  console.log('═'.repeat(50));
  Object.entries(stats).forEach(([key, value]) => {
    console.log(`  ${key}: ${value}`);
  });
  console.log('═'.repeat(50) + '\n');
}