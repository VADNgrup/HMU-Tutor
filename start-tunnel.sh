#!/bin/bash

SSH_USER="k64t"
SSH_HOST="112.137.129.245"
SSH_PORT="12168"

echo "=== Dang thiet lap SSH Tunnel toi server $SSH_HOST:$SSH_PORT ==="
echo "Forwarding:"
echo "  - Local 33034 -> Server 33034 (MongoDB)"
echo "  - Local 33041 -> Server 33041"
echo "  - Local 17474 -> Server 7474 (Neo4j Browser)"
echo "  - Local 17687 -> Server 7687 (Neo4j Bolt)"
echo "  - Local 8003  -> Server 8003 (Kafka / Redpanda Broker)"
echo ""

ssh \
  -L 33034:localhost:33034 \
  -L 33041:localhost:33041 \
  -L 17474:localhost:7474 \
  -L 17687:localhost:7687 \
  -L 8003:localhost:8003 \
  -p "$SSH_PORT" \
  "${SSH_USER}@${SSH_HOST}"
