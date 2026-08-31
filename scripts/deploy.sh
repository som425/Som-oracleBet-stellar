#!/bin/bash
set -euo pipefail

# OracleBet Deployment Script
# Usage: ./scripts/deploy.sh [testnet|mainnet]

NETWORK="${1:-testnet}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTRACT_DIR="$SCRIPT_DIR/../contract"

echo "=== OracleBet Deployment ==="
echo "Network: $NETWORK"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check if stellar CLI is installed
if ! command -v stellar &> /dev/null; then
    echo -e "${RED}Error: stellar CLI not found.${NC}"
    echo "Install it: curl -sSf https://soroban.stellar.org/install.sh | sh"
    exit 1
fi

# Check if cargo is installed
if ! command -v cargo &> /dev/null; then
    echo -e "${RED}Error: cargo not found.${NC}"
    echo "Install Rust: https://rustup.rs"
    exit 1
fi

# Step 1: Build
echo -e "${YELLOW}Step 1: Building contract...${NC}"
cd "$CONTRACT_DIR"
stellar contract build
echo -e "${GREEN}Build complete.${NC}"

# Step 2: Test
echo -e "${YELLOW}Step 2: Running tests...${NC}"
cargo test
echo -e "${GREEN}All tests passed.${NC}"

# Step 3: Check WASM size
WASM_PATH="target/wasm32v1-none/release/hello_world.wasm"
if [ -f "$WASM_PATH" ]; then
    SIZE=$(stat -c%s "$WASM_PATH" 2>/dev/null || stat -f%z "$WASM_PATH")
    echo "WASM size: $SIZE bytes"
    if [ "$SIZE" -gt 1048576 ]; then
        echo -e "${RED}Error: WASM exceeds 1MB limit${NC}"
        exit 1
    fi
fi

# Step 4: Generate keys (if not exist)
echo -e "${YELLOW}Step 3: Setting up keys...${NC}"
if ! stellar keys ls --network "$NETWORK" 2>/dev/null | grep -q "oraclebet-deployer"; then
    echo "Generating new deployer key..."
    stellar keys generate oraclebet-deployer --network "$NETWORK" --fund
    echo -e "${GREEN}Deployer key generated.${NC}"
else
    echo "Deployer key already exists."
fi

# Step 5: Deploy
echo -e "${YELLOW}Step 4: Deploying contract...${NC}"
CONTRACT_ID=$(stellar contract deploy \
    --wasm "$WASM_PATH" \
    --source-account oraclebet-deployer \
    --network "$NETWORK")

echo -e "${GREEN}Contract deployed: $CONTRACT_ID${NC}"

# Step 6: Initialize
echo -e "${YELLOW}Step 5: Initializing contract...${NC}"
echo "Enter admin address (or press Enter to use deployer):"
read -r ADMIN_ADDRESS
if [ -z "$ADMIN_ADDRESS" ]; then
    ADMIN_ADDRESS=$(stellar keys address oraclebet-deployer)
fi

echo "Enter oracle address:"
read -r ORACLE_ADDRESS

stellar contract invoke \
    --id "$CONTRACT_ID" \
    --source-account oraclebet-deployer \
    --network "$NETWORK" \
    -- initialize \
    --admin "$ADMIN_ADDRESS" \
    --oracle "$ORACLE_ADDRESS" \
    --config '{"platform_fee_bps": 250, "min_bet": 1000000, "max_bet": 1000000000, "bet_cooldown_secs": 0}'

echo -e "${GREEN}Contract initialized.${NC}"

# Step 7: Generate TypeScript bindings
echo -e "${YELLOW}Step 6: Generating TypeScript bindings...${NC}"
stellar contract bindings typescript \
    --network "$NETWORK" \
    --contract-id "$CONTRACT_ID" \
    --output-dir "$SCRIPT_DIR/../client/packages/contract"

echo -e "${GREEN}TypeScript bindings generated.${NC}"

echo ""
echo "=== Deployment Complete ==="
echo "Contract Address: $CONTRACT_ID"
echo "Admin: $ADMIN_ADDRESS"
echo "Oracle: $ORACLE_ADDRESS"
echo ""
echo "Next steps:"
echo "1. Update CONTRACT_ADDRESS in client/src/lib/contract.ts"
echo "2. Run: cd ../client && bun install && bun run dev"
