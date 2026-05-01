import dotenv from 'dotenv';
import { resolve } from 'path';

// ✅ ÖNEMLİ: .env dosyasını yükle (production'da database bilgilerini okuyabilmek için)
dotenv.config({ path: resolve(process.cwd(), '.env') });

import { AppDataSource } from './src/config/database';

async function runMigrations() {
  // Debug: Database bilgilerini göster (şifre hariç)
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || '5432',
    username: process.env.DB_USERNAME || 'emotix',
    database: process.env.DB_DATABASE || 'emotix',
  };
  console.log('📊 Database Config:', JSON.stringify(dbConfig, null, 2));
  try {
    console.log('🔄 Initializing database connection...');
    await AppDataSource.initialize();
    console.log('✅ Database connected');

    console.log('🔄 Running migrations...');
    await AppDataSource.runMigrations();
    console.log('✅ Migrations completed successfully!');

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigrations();

