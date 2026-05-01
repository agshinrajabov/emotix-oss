module.exports = {
  apps: [
    {
      name: 'emotix-backend',
      script: 'dist/server.js',
      cwd: './',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      time: true,
      // Longer delay between restarts to allow port to be released
      exp_backoff_restart_delay: 5000,
      max_restarts: 15,
      min_uptime: '15s',
      // Give processes time to shutdown cleanly
      kill_timeout: 10000,
      // Wait for app to be ready
      listen_timeout: 30000,
    },
  ],
};
