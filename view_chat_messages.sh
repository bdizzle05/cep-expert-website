#!/bin/bash

# Script to view readable chat messages from a thread
# Usage: ./view_chat_messages.sh [thread-id]

DB_PATH="$HOME/Library/Application Support/Cursor/User/globalStorage/state.vscdb"

if [ -z "$1" ]; then
    echo "Usage: $0 <thread-id>"
    echo ""
    echo "Found threads with 'cep-expert-website':"
    echo "  Thread 1: 1f6e1b10-00c4-410b-b6be-a4243aad8891"
    echo "  Thread 2: 7456160a-5104-4028-8aae-4dd1caa089f4 (most activity)"
    echo ""
    echo "Example: $0 7456160a-5104-4028-8aae-4dd1caa089f4"
    exit 1
fi

THREAD_ID=$1

echo "Chat Messages for Thread: $THREAD_ID"
echo "====================================="
echo ""

# Get all bubble IDs for this thread
BUBBLE_IDS=$(sqlite3 "$DB_PATH" "SELECT substr(key, length('bubbleId:$THREAD_ID:')+1) FROM cursorDiskKV WHERE key LIKE 'bubbleId:$THREAD_ID:%' ORDER BY key;" 2>/dev/null)

for BUBBLE_ID in $BUBBLE_IDS; do
    echo "--- Bubble: $BUBBLE_ID ---"

    # Try to extract text content from the bubble
    VALUE=$(sqlite3 "$DB_PATH" "SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:$THREAD_ID:$BUBBLE_ID';" 2>/dev/null)

    # Try to parse as JSON and extract text fields
    if command -v python3 &> /dev/null; then
        TEXT=$(echo "$VALUE" | python3 -c "import sys, json; data=json.load(sys.stdin); print(data.get('text', data.get('message', data.get('content', str(data)[:200]))))" 2>/dev/null)
        if [ ! -z "$TEXT" ] && [ "$TEXT" != "None" ]; then
            echo "$TEXT"
        else
            echo "[Binary data or complex structure - use extract_chat.sh to view full JSON]"
        fi
    else
        echo "[JSON data - install python3 to view parsed content]"
    fi
    echo ""
done

echo ""
echo "To view full JSON structure of a bubble:"
echo "sqlite3 \"$DB_PATH\" \"SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:$THREAD_ID:BUBBLE_ID';\" | python3 -m json.tool"

