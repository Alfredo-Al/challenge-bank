# Deployment (AWS, Free plan)

```
Browser ──HTTPS──► CloudFront (https://<id>.cloudfront.net, TLS + security headers)
                     ├─ /*      → S3 bucket (private, Origin Access Control) — React build
                     └─ /api/*  → EC2 t3.micro :80 (only reachable from CloudFront + secret header)
                                   └─ docker compose: NestJS API + PostgreSQL 16
```

Everything is defined in [`template.yaml`](template.yaml) (CloudFormation). One URL serves the app and the API,
so there is no CORS and HTTPS comes from CloudFront's default certificate (no domain needed).

**Cost.** On an AWS account on the Free plan (accounts created after 15 Jul 2025) usage is paid from the
sign-up credits and nothing is billed. This stack uses roughly USD 12/month of credits (EC2 t3.micro + 10 GB gp3
+ one public IPv4); S3, CloudFront, the CloudFront Function, SSM and Budgets stay inside always-free quotas.
The template sets `CPUCredits: standard` so the instance never buys extra CPU credits.

## Prerequisites
- AWS CLI v2 configured for the **personal** Free-plan account (`aws sts get-caller-identity` shows it). Use a region your account allows; this deployment runs in `us-east-2` (`export AWS_REGION=us-east-2`), CloudFront is global.
- The Session Manager plugin for the AWS CLI (only for step 2).
- The branch you deploy is pushed to the public GitHub repository (the instance clones it).

## 1. Create the stack
```bash
PREFIX_LIST=$(aws ec2 describe-managed-prefix-lists \
  --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
  --query 'PrefixLists[0].PrefixListId' --output text)
ORIGIN_SECRET=$(openssl rand -hex 24)   # keep it: it also goes into the server .env (step 2)

aws cloudformation deploy \
  --stack-name checkout-store \
  --template-file infra/template.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    CloudFrontPrefixListId="$PREFIX_LIST" \
    OriginSecret="$ORIGIN_SECRET" \
    RepoUrl=https://github.com/<user>/<repo>.git \
    GitHubRepo=<user>@<owner-id>/<repo>@<repo-id> \
    PaymentApiOrigin=https://<sandbox-api-host> \
    AlertEmail=<your-email>
```
`GitHubRepo` must match the subject of GitHub's OIDC token, which includes the immutable owner and repository ids:
`curl -s https://api.github.com/repos/<user>/<repo> | jq -r '"\(.owner.login)@\(.owner.id)/\(.name)@\(.id)"'`.
CloudFront takes 5–10 minutes. Confirm the budget e-mail subscription if you passed `AlertEmail`.

```bash
aws cloudformation describe-stacks --stack-name checkout-store --query 'Stacks[0].Outputs' --output table
```

## 2. Create the server `.env` (secrets never go through git or chat)
```bash
aws ssm start-session --target <InstanceId>
sudo -i
test -f /opt/app/.bootstrap-done && echo ready      # wait until the first-boot script finished
cat > /opt/app/backend/.env <<'EOF'
POSTGRES_PASSWORD=<openssl rand -hex 24>
PAYMENT_API_BASE_URL=<sandbox base URL, ends in /v1>
PAYMENT_PUBLIC_KEY=<public sandbox key>
PAYMENT_PRIVATE_KEY=<private sandbox key>
PAYMENT_INTEGRITY_SECRET=<integrity secret>
FRONTEND_ORIGIN=https://<id>.cloudfront.net
ORIGIN_SECRET=<same value as the OriginSecret parameter>
EOF
chmod 600 /opt/app/backend/.env
exit; exit
```
The API refuses to start if any of these is missing (Joi validation in `backend/src/app.module.ts`).

## 3. Configure the GitHub pipeline
Repository → Settings → Secrets and variables → Actions → **Variables** (none of them is secret):

| Variable | Value |
|---|---|
| `AWS_REGION` | `us-east-2` |
| `AWS_DEPLOY_ROLE_ARN` | stack output `DeployRoleArn` |
| `VITE_PAYMENT_API_BASE_URL` | sandbox base URL, ends in `/v1` |
| `VITE_PAYMENT_PUBLIC_KEY` | public sandbox key (never the private one) |

The role trusts only GitHub's OIDC tokens for pushes to `DeployBranch` (default `production`) of `GitHubRepo`, and
can only read the stack outputs, run commands on the API instance, publish to the bucket and invalidate the distribution.

## 4. Release
Merge into `production` (pull request from `master`). [.github/workflows/deploy.yml](../.github/workflows/deploy.yml)
runs both test suites, then:
1. `scripts/deploy-backend.sh`: through SSM, checks out `production` on the instance and runs
   `docker compose -f docker-compose.prod.yml up -d --build`. The container runs the migrations and the (idempotent)
   seed before starting. The first build takes several minutes on a t3.micro.
2. `scripts/deploy-frontend.sh`: builds the SPA, syncs it to S3 and invalidates CloudFront.

Both scripts also work by hand with AWS CLI credentials (`BRANCH=<branch>` to deploy another branch; export the two
`VITE_PAYMENT_*` variables for the frontend).

## Verify
```bash
APP=https://<id>.cloudfront.net
curl -sI $APP | grep -iE 'strict-transport|content-security|x-content-type|x-frame'
curl -s  $APP/api/v1/products                                   # seeded product (JSON)
curl -s  $APP/api/v1/sales/00000000-0000-4000-8000-000000000000/status   # JSON 404, not HTML
curl -sI $APP/checkout | head -1                                 # 200 (SPA route)
curl -s -m 5 http://<instance-public-dns>/api/v1/products || echo "blocked (expected)"
```
Then open `$APP` on a phone, buy with a sandbox test card, and scan `$APP` on https://observatory.mozilla.org.

## Update / tear down
- Code changes: merge into `production` (step 4).
- Infrastructure changes: rerun step 1 (same parameters).
- Do not stop the instance: its public DNS (the CloudFront origin) changes on stop/start. If it happens, rerun step 1.
- Remove everything: `aws s3 rm s3://<BucketName> --recursive && aws cloudformation delete-stack --stack-name checkout-store`.
