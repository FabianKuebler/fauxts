#!/bin/sh
set -e

# Download n8n node definitions if not present
NODES_FILE="packages/type-generator/nodes.json"
if [ ! -f "$NODES_FILE" ]; then
    echo "Downloading n8n node definitions..."
    bun run download-nodes
fi

# Generate types if type-store doesn't exist
TYPE_STORE="packages/type-generator/type-store"
if [ ! -d "$TYPE_STORE" ] || [ ! -f "$TYPE_STORE/index.json" ]; then
    echo "Generating TypeScript type definitions..."
    bun run generate-types
fi

# Execute the main command
exec "$@"
