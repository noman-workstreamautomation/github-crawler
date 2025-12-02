import dotenv from 'dotenv';
import { runMigrations } from '../src/infrastructure/database/migrations.js';

dotenv.config();

/**
 * Script to set up the PostgreSQL database schema.
 */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.error('❌ DATABASE_URL environment variable is required');
    process.exit(1);
  }

  try {
    console.log('🔧 Setting up PostgreSQL database...\n');
    await runMigrations(databaseUrl);
    console.log('\n✅ Database setup completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Database setup failed:', error);
    process.exit(1);
  }
}

main();