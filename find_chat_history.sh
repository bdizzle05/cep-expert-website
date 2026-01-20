#!/bin/bash

# Script to search for chat history related to cep-expert-website
# in Cursor's global storage database

DB_PATH="$HOME/Library/Application Support/Cursor/User/globalStorage/state.vscdb"

echo "Searching for chat history in Cursor database..."
echo "Database: $DB_PATH"
echo ""

# Get all unique thread IDs (the first UUID in keys like bubbleId:UUID:...)
echo "=== Unique Thread IDs (first 30) ==="
sqlite3 "$DB_PATH" "SELECT DISTINCT substr(key, instr(key, ':')+1, 36) as thread_id FROM cursorDiskKV WHERE key LIKE 'bubbleId:%' LIMIT 30;" 2>/dev/null

echo ""
echo "=== Searching for 'cep-expert-website' in database values ==="
# Note: This searches the raw BLOB data, which may contain encoded text
sqlite3 "$DB_PATH" "SELECT key FROM cursorDiskKV WHERE value LIKE '%cep-expert-website%' LIMIT 20;" 2>/dev/null

echo ""
echo "=== Checking ItemTable for relevant keys ==="
sqlite3 "$DB_PATH" "SELECT key FROM ItemTable WHERE key LIKE '%chat%' OR key LIKE '%conversation%' OR key LIKE '%thread%' LIMIT 30;" 2>/dev/null

echo ""
echo "=== Sample bubbleId keys (first 20) ==="
sqlite3 "$DB_PATH" "SELECT key FROM cursorDiskKV WHERE key LIKE 'bubbleId:%' LIMIT 20;" 2>/dev/null

echo ""
echo "=== To extract a specific thread's data, use a thread ID like: ==="
echo "sqlite3 \"$DB_PATH\" \"SELECT key, length(value) FROM cursorDiskKV WHERE key LIKE 'bubbleId:THREAD_ID:%';\""

