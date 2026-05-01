#!/bin/bash
# Emotix Backend Pre-Start Hook
# Kills any process using port 3001 before starting the server
# This prevents EADDRINUSE errors during PM2 restarts

PORT=3001
echo "🔄 Pre-start: Checking port $PORT..."

# Find and kill any process using the port
PID=$(lsof -t -i:$PORT 2>/dev/null)
if [ -n "$PID" ]; then
    echo "⚠️ Killing process $PID on port $PORT..."
    kill -9 $PID 2>/dev/null || true
    sleep 1
    echo "✅ Port $PORT is now free"
else
    echo "✅ Port $PORT is already free"
fi

# Start the Node.js server
echo "🚀 Starting Emotix Backend..."
cd "$(dirname "$0")/.."
exec node dist/server.js
