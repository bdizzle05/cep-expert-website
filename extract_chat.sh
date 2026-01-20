#!/bin/bash

# Script to extract chat history related to cep-expert-website
# Usage: ./extract_chat.sh [thread-id]

DB_PATH="$HOME/Library/Application Support/Cursor/User/globalStorage/state.vscdb"

if [ -z "$1" ]; then
    echo "Found threads mentioning 'cep-expert-website':"
    echo ""
    echo "Thread 1: 1f6e1b10-00c4-410b-b6be-a4243aad8891"
    echo "Thread 2: 7456160a-5104-4028-8aae-4dd1caa089f4 (most activity)"
    echo ""
    echo "Usage: $0 <thread-id>"
    echo "Example: $0 7456160a-5104-4028-8aae-4dd1caa089f4"
    exit 1
fi

THREAD_ID=$1

echo "Extracting chat data for thread: $THREAD_ID"
echo "=========================================="
echo ""

# Get composerData (main conversation data)
echo "=== Composer Data ==="
sqlite3 "$DB_PATH" "SELECT value FROM cursorDiskKV WHERE key = 'composerData:$THREAD_ID';" 2>/dev/null | python3 -m json.tool 2>/dev/null || sqlite3 "$DB_PATH" "SELECT value FROM cursorDiskKV WHERE key = 'composerData:$THREAD_ID';" 2>/dev/null

echo ""
echo "=== Bubble IDs in this thread ==="
sqlite3 "$DB_PATH" "SELECT key, length(value) as size_bytes FROM cursorDiskKV WHERE key LIKE 'bubbleId:$THREAD_ID:%' ORDER BY key;" 2>/dev/null

echo ""
echo "=== Checkpoint IDs in this thread ==="
sqlite3 "$DB_PATH" "SELECT key FROM cursorDiskKV WHERE key LIKE 'checkpointId:$THREAD_ID:%' ORDER BY key LIMIT 10;" 2>/dev/null

echo ""
echo "=== Message Request Contexts ==="
sqlite3 "$DB_PATH" "SELECT key FROM cursorDiskKV WHERE key LIKE 'messageRequestContext:$THREAD_ID:%' ORDER BY key LIMIT 10;" 2>/dev/null

echo ""
echo "=== To view a specific bubble's content: ==="
echo "sqlite3 \"$DB_PATH\" \"SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:$THREAD_ID:BUBBLE_ID';\" | python3 -m json.tool"

