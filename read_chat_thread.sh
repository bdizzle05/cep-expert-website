#!/bin/bash

# Script to read and display chat messages from a thread in a readable format
# Usage: ./read_chat_thread.sh [thread-id]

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

echo "Chat Conversation Thread: $THREAD_ID"
echo "====================================="
echo ""

# Get composerData to find the order of bubbles
COMPOSER_DATA=$(sqlite3 "$DB_PATH" "SELECT value FROM cursorDiskKV WHERE key = 'composerData:$THREAD_ID';" 2>/dev/null)

if [ -z "$COMPOSER_DATA" ]; then
    echo "No composerData found for this thread."
    echo "Listing all bubbles instead..."
    echo ""

    # Fallback: get all bubbles
    BUBBLE_IDS=$(sqlite3 "$DB_PATH" "SELECT substr(key, length('bubbleId:$THREAD_ID:')+1) FROM cursorDiskKV WHERE key LIKE 'bubbleId:$THREAD_ID:%' ORDER BY key;" 2>/dev/null)
else
    # Extract bubble IDs in order from composerData
    BUBBLE_IDS=$(echo "$COMPOSER_DATA" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    headers = data.get('fullConversationHeadersOnly', [])
    for header in headers:
        print(header.get('bubbleId', ''))
except:
    pass
" 2>/dev/null)
fi

MESSAGE_NUM=1

for BUBBLE_ID in $BUBBLE_IDS; do
    if [ -z "$BUBBLE_ID" ]; then
        continue
    fi

    # Get the bubble data
    BUBBLE_DATA=$(sqlite3 "$DB_PATH" "SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:$THREAD_ID:$BUBBLE_ID';" 2>/dev/null)

    if [ -z "$BUBBLE_DATA" ]; then
        continue
    fi

    # Extract type (1 = user message, 2 = assistant message) and text
    RESULT=$(echo "$BUBBLE_DATA" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    msg_type = data.get('type', '?')
    text = data.get('text', '')
    created_at = data.get('createdAt', '')

    if msg_type == 1:
        sender = 'USER'
    elif msg_type == 2:
        sender = 'ASSISTANT'
    else:
        sender = 'UNKNOWN'

    print(f'{sender}|{created_at}|{text}')
except Exception as e:
    print(f'ERROR| |Error parsing: {str(e)[:50]}')
" 2>/dev/null)

    IFS='|' read -r SENDER CREATED_AT TEXT <<< "$RESULT"

    echo "[$MESSAGE_NUM] $SENDER"
    if [ ! -z "$CREATED_AT" ] && [ "$CREATED_AT" != " " ]; then
        echo "Time: $CREATED_AT"
    fi
    echo "$TEXT"
    echo ""

    MESSAGE_NUM=$((MESSAGE_NUM + 1))
done

echo "====================================="
echo "End of conversation"
echo ""
echo "To view raw JSON data for a specific bubble:"
echo "sqlite3 \"$DB_PATH\" \"SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:$THREAD_ID:BUBBLE_ID';\" | python3 -m json.tool"

