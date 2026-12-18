#!/usr/bin/env bash
# Pull the branch on the EC2 host and rebuild/restart the API + PostgreSQL stack, through SSM
# (no SSH port open). The server's backend/.env must exist first (see infra/README.md).
# Optional env: STACK (default checkout-store), BRANCH (default production), AWS_PROFILE.
set -euo pipefail

STACK="${STACK:-checkout-store}"
BRANCH="${BRANCH:-production}"
[[ "$BRANCH" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "Invalid branch name: $BRANCH" >&2; exit 1; }

INSTANCE_ID="$(aws cloudformation describe-stacks --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='InstanceId'].OutputValue" --output text)"

read -r -d '' SCRIPT <<EOF || true
set -euo pipefail
cd /opt/app
test -f backend/.env || { echo 'backend/.env is missing on the server: create it first (infra/README.md, step 2)'; exit 1; }
git fetch --prune origin
git checkout -B "$BRANCH" "origin/$BRANCH"
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d --build --remove-orphans
docker image prune -f > /dev/null
for i in \$(seq 1 30); do curl -fsS http://localhost/health && exit 0; sleep 5; done
echo 'API did not become healthy'; docker compose -f docker-compose.prod.yml logs --tail 50 api; exit 1
EOF

PARAMS="$(python3 -c 'import json,sys; print(json.dumps({"commands": [sys.argv[1]], "executionTimeout": ["1800"]}))' "$SCRIPT")"
COMMAND_ID="$(aws ssm send-command --instance-ids "$INSTANCE_ID" --document-name AWS-RunShellScript \
  --comment "deploy $BRANCH" --parameters "$PARAMS" --query Command.CommandId --output text)"
echo "Deploying $BRANCH to $INSTANCE_ID (command $COMMAND_ID); the first build takes a few minutes..."

while true; do
  STATUS="$(aws ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" \
    --query Status --output text 2>/dev/null || echo Pending)"
  case "$STATUS" in
    Pending|InProgress|Delayed) sleep 10 ;;
    *) break ;;
  esac
done

aws ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" \
  --query '[StandardOutputContent, StandardErrorContent]' --output text | tail -40
echo "Status: $STATUS"
[[ "$STATUS" == "Success" ]]
