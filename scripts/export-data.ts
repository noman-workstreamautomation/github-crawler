import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { PostgresRepositoryStore } from '../src/infrastructure/database/PostgresRepositoryStore.js';

dotenv.config();

/**
 * Script to export crawled data to CSV format.
 */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.error('❌ DATABASE_URL environment variable is required');
    process.exit(1);
  }

  const repositoryStore = new PostgresRepositoryStore(databaseUrl);

  try {
    console.log('📤 Exporting data from database...\n');

    const repositories = await repositoryStore.getAllRepositories();

    if (repositories.length === 0) {
      console.log('⚠️  No repositories found in database');
      process.exit(0);
    }

    const outputDir = path.join(process.cwd(), 'output');
    ensureDirectoryExists(outputDir);

    const csvPath = path.join(outputDir, 'data.csv');
    const csvContent = generateCSV(repositories);
    
    fs.writeFileSync(csvPath, csvContent);

    const fileSizeKB = (fs.statSync(csvPath).size / 1024).toFixed(2);
    console.log(`✅ Exported ${repositories.length.toLocaleString()} repositories to: ${csvPath}`);
    console.log(`📊 File size: ${fileSizeKB} KB\n`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Export failed:', error);
    process.exit(1);
  } finally {
    await repositoryStore.close();
  }
}

function ensureDirectoryExists(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function generateCSV(repositories: any[]): string {
  const headers = 'id,name,owner,stars,created_at,updated_at,last_crawled_at\n';
  
  const rows = repositories.map(repo =>
    `${repo. databaseId},"${escapeCsvField(repo.name)}","${escapeCsvField(repo.owner)}",${repo.stars},${repo. createdAt.toISOString()},${repo.updatedAt.toISOString()},${repo.lastCrawledAt. toISOString()}`
  ).join('\n');

  return headers + rows;
}

function escapeCsvField(field: string): string {
  return field.replace(/"/g, '""');
}

main();