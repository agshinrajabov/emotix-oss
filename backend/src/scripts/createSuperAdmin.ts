import { Client } from 'pg';
import * as bcrypt from 'bcrypt';

async function createSuperAdmin() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: process.env.DB_USER || 'emotix',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'emotix',
  });

  try {
    await client.connect();
    console.log('✅ Database connected');

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@emotix.com';
    const adminPassword = process.env.ADMIN_PASSWORD;
    
    if (!adminPassword) {
      console.error('❌ ADMIN_PASSWORD environment variable is required!');
      console.error('   Usage: ADMIN_PASSWORD="YourSecurePassword" npx ts-node src/scripts/createSuperAdmin.ts');
      process.exit(1);
    }
    
    const hashedPassword = await bcrypt.hash(adminPassword, 12);

    // Check if user exists
    const existingUser = await client.query(
      'SELECT id FROM users WHERE email = $1',
      [adminEmail]
    );

    if (existingUser.rows.length > 0) {
      // Update existing user
      await client.query(
        `UPDATE users 
         SET password = $1, "isSuperAdmin" = true, "isActive" = true 
         WHERE email = $2`,
        [hashedPassword, adminEmail]
      );
      console.log('✅ Existing user updated to superadmin:', adminEmail);
    } else {
      // Create new user
      await client.query(
        `INSERT INTO users (id, email, password, name, "isSuperAdmin", "isActive", "emailVerified", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, true, true, true, NOW(), NOW())`,
        [adminEmail, hashedPassword, 'Super Admin']
      );
      console.log('✅ Superadmin created:', adminEmail);
    }

    console.log('\n🔐 Login credentials:');
    console.log('   Email:', adminEmail);
    console.log('   Password:', adminPassword);
    console.log('\n');

    await client.end();
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    await client.end();
    process.exit(1);
  }
}

createSuperAdmin();
