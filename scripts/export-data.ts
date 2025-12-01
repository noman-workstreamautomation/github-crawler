import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { PostgresRepositoryStore } from '../src/infrastructure/database/PostgresRepositoryStore.js';

dotenv.config();

async function main() {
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

    // Create output directory if it doesn't exist
    const outputDir = path.join(process.cwd(), 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Generate CSV
    const csvPath = path.join(outputDir, 'data.csv');
    const headers = 'id,name,owner,stars,created_at,updated_at,last_crawled_at\n';
    
    const rows = repositories.map(repo => 
      `${repo. databaseId},"${repo.name}","${repo.owner}",${repo.stars},${repo. createdAt. toISOString()},${repo.updatedAt.toISOString()},${repo.lastCrawledAt. toISOString()}`
    ).join('\n');

    fs.writeFileSync(csvPath, headers + rows);

    console.log(`✅ Exported ${repositories.length. toLocaleString()} repositories to: ${csvPath}`);
    console.log(`📊 File size: ${(fs.statSync(csvPath).size / 1024). toFixed(2)} KB\n`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Export failed:', error);
    process. exit(1);
  } finally {
    await repositoryStore.close();
  }
}

main();