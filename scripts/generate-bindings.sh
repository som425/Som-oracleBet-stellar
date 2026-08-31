#!/bin/bash
set -euo pipefail

# Generate TypeScript bindings from deployed contract
# Usage: ./scripts/generate-bindings.sh <CONTRACT_ADDRESS> [network]

CONTRACT_ADDRESS="${1:?Usage: $0 <CONTRACT_ADDRESS> [network]}"
NETWORK="${2:-testnet}"

echo "=== Generating TypeScript Bindings ==="
echo "Contract: $CONTRACT_ADDRESS"
echo "Network: $NETWORK"
echo ""

# Check if stellar CLI is installed
if ! command -v stellar &> /dev/null; then
    echo "Error: stellar CLI not found."
    echo "Install it: curl -sSf https://soroban.stellar.org/install.sh | sh"
    exit 1
fi

# Generate bindings
stellar contract bindings typescript \
    --network "$NETWORK" \
    --contract-id "$CONTRACT_ADDRESS" \
    --output-dir "$(dirname "$0")/../client/packages/contract"

echo ""
echo "Bindings generated at client/packages/contract/"
echo "Run 'cd client && bun install' to link the package."
