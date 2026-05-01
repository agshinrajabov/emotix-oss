-- Check if admin user exists and has superadmin flag
SELECT id, email, name, "isSuperAdmin", "isActive" 
FROM users 
WHERE email = 'admin@emotix.com';
