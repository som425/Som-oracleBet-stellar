#!/bin/bash
set -euo pipefail

# Run all tests
# Usage: ./scripts/test-all.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR/.."

echo "=== Running All Tests ==="
echo ""

# Contract tests
echo "--- Contract Tests ---"
cd "$PROJECT_DIR/contract"
cargo test
echo ""

# Frontend tests
echo "--- Frontend Tests ---"
cd "$PROJECT_DIR/client"
bun test --isolate
echo ""

# Frontend type check
echo "--- Frontend Type Check ---"
cd "$PROJECT_DIR/client"
bun run typecheck
echo ""

# Frontend build
echo "--- Frontend Build ---"
cd "$PROJECT_DIR/client"
bun run build
echo ""

echo "=== All Tests Passed ==="
