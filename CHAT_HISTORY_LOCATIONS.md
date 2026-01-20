# Cursor Chat History Locations

## Database Location

The chat history is stored in:
```
~/Library/Application Support/Cursor/User/globalStorage/state.vscdb
```

This is a SQLite database with two main tables:
- `cursorDiskKV` - Stores chat messages, bubbles, checkpoints, etc.
- `ItemTable` - Stores UI state and other settings

## Found Conversations About "cep-expert-website"

### Thread 1: `1f6e1b10-00c4-410b-b6be-a4243aad8891`
- Contains 2 bubble messages mentioning "cep-expert-website"

### Thread 2: `7456160a-5104-4028-8aae-4dd1caa089f4` (Most Active)
- Contains multiple bubble messages
- Has composerData entry (main conversation data)
- Multiple message request contexts

## Scripts to Explore Chat History

### `find_chat_history.sh`
Searches for threads and keys related to chat history:
```bash
./find_chat_history.sh
```

### `extract_chat.sh`
Extracts data for a specific thread:
```bash
./extract_chat.sh <thread-id>
# Example:
./extract_chat.sh 7456160a-5104-4028-8aae-4dd1caa089f4
```

## Key Patterns in Database

- `bubbleId:<thread-id>:<bubble-id>` - Individual chat bubbles/messages
- `composerData:<thread-id>` - Main conversation data for a thread
- `checkpointId:<thread-id>:<checkpoint-id>` - Checkpoints/snapshots in conversations
- `messageRequestContext:<thread-id>:<message-id>` - Request context for messages
- `workbench.panel.composerChatViewPane.<uuid>.hidden` - UI state for chat panels

## Viewing Chat Data

The values in the database are stored as BLOB/JSON. To view them properly:

```bash
# View composerData (main conversation)
sqlite3 ~/Library/Application\ Support/Cursor/User/globalStorage/state.vscdb \
  "SELECT value FROM cursorDiskKV WHERE key = 'composerData:7456160a-5104-4028-8aae-4dd1caa089f4';" \
  | python3 -m json.tool

# View a specific bubble
sqlite3 ~/Library/Application\ Support/Cursor/User/globalStorage/state.vscdb \
  "SELECT value FROM cursorDiskKV WHERE key = 'bubbleId:7456160a-5104-4028-8aae-4dd1caa089f4:BUBBLE_ID';" \
  | python3 -m json.tool
```

## Scripts Summary

1. **find_chat_history.sh** - Searches for chat threads mentioning "cep-expert-website"
2. **extract_chat.sh** - Extracts metadata and structure for a specific thread
3. **read_chat_thread.sh** - Reads and displays messages from a thread in readable format
4. **view_chat_messages.sh** - Alternative viewer for chat messages

## Current Conversation

The thread `7456160a-5104-4028-8aae-4dd1caa089f4` contains the **current conversation** you're having! It includes:
- Your initial message: "Can you find the chat around cep-expert-website"
- Your follow-up: "guide me to chat history, this chat was done outside of a project"
- Your request: "Help search for chat history files in common Cursor storage locations?"

To view it:
```bash
./read_chat_thread.sh 7456160a-5104-4028-8aae-4dd1caa089f4
```

## Notes

- Chat history done "outside of a project" (empty window chats) is stored in the globalStorage database
- Each conversation thread has a unique UUID
- The data is stored in JSON format within the database
- User messages have text in the `text` field
- Assistant messages may be stored in streaming format or different structure

