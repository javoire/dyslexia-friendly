#!/usr/bin/env bash
# Uploads PACKAGE_PATH to the Chrome Web Store and submits it for review,
# through the Chrome Web Store API v2.
#
# Needs ACCESS_TOKEN (scope https://www.googleapis.com/auth/chromewebstore),
# PUBLISHER_ID and APP_ID. Run from the directory that holds the package.

set -euo pipefail

api="https://chromewebstore.googleapis.com"
item="publishers/${PUBLISHER_ID}/items/${APP_ID}"
auth=(-H "Authorization: Bearer ${ACCESS_TOKEN}")

echo "Uploading version $(jq -r '.version' src/extension/manifest.json)"
state=$(curl --fail-with-body -sS "${auth[@]}" -X POST -T "${PACKAGE_PATH}" "${api}/upload/v2/${item}:upload" | jq -r .uploadState)
for _ in $(seq 180); do
  case "$state" in
    *IN_PROGRESS*)
      sleep 5
      state=$(curl --fail-with-body -sS "${auth[@]}" "${api}/v2/${item}:fetchStatus" | jq -r .lastAsyncUploadState)
      ;;
    *) break ;;
  esac
done
echo "Upload: ${state}"
if [ "$state" != SUCCEEDED ]; then
  echo "The upload did not succeed." >&2
  exit 1
fi

# Submits the upload for review. Fails while an earlier submission is still
# in review; submit from the Developer Dashboard once it clears.
curl --fail-with-body -sS "${auth[@]}" -H "Content-Length: 0" -X POST "${api}/v2/${item}:publish" | jq .

# Tells the release workflow the store accepted the submission.
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "published=true" >> "$GITHUB_OUTPUT"
fi
