#!/usr/bin/env bash
# Build the SPA for production and publish it to the stack's S3 bucket behind CloudFront.
# Required env: VITE_PAYMENT_API_BASE_URL, VITE_PAYMENT_PUBLIC_KEY (public sandbox key).
# Optional env: STACK (default checkout-store), AWS_PROFILE.
set -euo pipefail

STACK="${STACK:-checkout-store}"
: "${VITE_PAYMENT_API_BASE_URL:?export VITE_PAYMENT_API_BASE_URL (sandbox base URL)}"
: "${VITE_PAYMENT_PUBLIC_KEY:?export VITE_PAYMENT_PUBLIC_KEY (public sandbox key)}"

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
BUCKET="$(output BucketName)"
DIST_ID="$(output DistributionId)"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT/frontend"
npm ci
# Same-origin API path: CloudFront routes /api/* to the API, so no CORS and no hard-coded host.
VITE_API_URL=/api/v1 npm run build

# Hashed assets first (cache forever), then everything else (always revalidate) so index.html
# never points at assets that are not uploaded yet.
aws s3 sync dist/assets "s3://$BUCKET/assets" --delete \
  --cache-control "public, max-age=31536000, immutable"
aws s3 sync dist "s3://$BUCKET" --delete --exclude "assets/*" \
  --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" \
  --query 'Invalidation.Id' --output text

echo "Frontend published: $(output AppUrl)"
