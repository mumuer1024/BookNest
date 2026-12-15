#!/usr/bin/env bash
# Resolve the latest heartleo/zlib release for the upstream check.
#
# Unauthenticated api.github.com calls share a 60 request/hour limit per
# runner IP and fail with HTTP 403 once that bucket is spent. Authenticate
# with the workflow token so the call uses this repository's limit. If that
# call is still rejected, take the tag from the public /releases/latest
# redirect, which is not served by the REST API.
set -euo pipefail

if [ -z "${GH_TOKEN:-}" ]; then
  echo "GH_TOKEN is empty. Refusing to call the GitHub API unauthenticated." >&2
  exit 1
fi

api_url="https://api.github.com/repos/heartleo/zlib/releases/latest"
web_url="https://github.com/heartleo/zlib/releases/latest"
user_agent="BookNest-upstream-zlib-check"
api_body="/tmp/zlib-release.json"
api_headers="/tmp/zlib-release.headers"
redirect_headers="/tmp/zlib-release-redirect.headers"

log_api_failure() {
  local code="$1"
  echo "GitHub API GET /repos/heartleo/zlib/releases/latest returned HTTP ${code}." >&2
  if [ -f "${api_headers}" ]; then
    awk '
      {
        gsub("\r", "")
        name = tolower($1)
      }
      name ~ /^x-ratelimit-/ || name == "retry-after:" || name == "x-github-request-id:" {
        print
      }
    ' "${api_headers}" >&2 || true
  fi
  node -e '
    const fs = require("fs");
    let text = "";
    try {
      text = fs.readFileSync(process.argv[1], "utf8");
    } catch {
      process.exit(0);
    }
    let detail = text.replace(/\s+/g, " ").trim().slice(0, 500);
    try {
      const parsed = JSON.parse(text);
      const parts = [parsed.message, parsed.documentation_url].filter(Boolean);
      if (parts.length) detail = parts.join(" ");
    } catch {}
    detail = detail.replace(/\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+\b/g, "[redacted]");
    if (detail) console.error(detail);
  ' "${api_body}"
}

http_code="$(curl -sS --retry 2 --retry-delay 1 --retry-connrefused \
  -o "${api_body}" \
  -D "${api_headers}" \
  -w "%{http_code}" \
  -H "Authorization: Bearer ${GH_TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2022-11-28" \
  -H "User-Agent: ${user_agent}" \
  "${api_url}")" || http_code="000"

api_ok=0
if [ "${http_code}" = "200" ]; then
  if node -e '
    const fs = require("fs");
    const rel = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    if (!String(rel.tag_name || "").trim()) process.exit(1);
  ' "${api_body}"; then
    api_ok=1
  else
    echo "GitHub API returned HTTP 200 without a release tag_name." >&2
  fi
fi

if [ "${api_ok}" -ne 1 ]; then
  log_api_failure "${http_code}"
  echo "Resolving the latest tag from the public releases redirect." >&2
  web_code="$(curl -sS --retry 2 --retry-delay 1 --retry-connrefused \
    -o /dev/null \
    -D "${redirect_headers}" \
    -w "%{http_code}" \
    -H "User-Agent: ${user_agent}" \
    "${web_url}")" || web_code="000"
  location="$(awk '
    {
      gsub("\r", "")
    }
    tolower($1) == "location:" {
      print $2
      exit
    }
  ' "${redirect_headers}" 2>/dev/null || true)"
  tag="${location##*/}"
  case "${web_code}" in
    301|302|307|308) ;;
    *)
      echo "Public releases redirect returned HTTP ${web_code} (location: ${location:-none})." >&2
      exit 1
      ;;
  esac
  case "${location}" in
    https://github.com/heartleo/zlib/releases/tag/v[0-9]*.[0-9]*.[0-9]*|\
/heartleo/zlib/releases/tag/v[0-9]*.[0-9]*.[0-9]*) ;;
    *)
      echo "Public releases redirect location is not a heartleo/zlib release tag: ${location:-none}" >&2
      exit 1
      ;;
  esac
  if ! [[ "${tag}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Public releases redirect tag is not plain semver: ${tag}" >&2
    exit 1
  fi
  TAG="${tag}" node -e '
    const fs = require("fs");
    fs.writeFileSync(process.argv[1], JSON.stringify({ tag_name: process.env.TAG }) + "\n");
  ' "${api_body}"
  echo "Latest heartleo/zlib tag from the public releases redirect: ${tag}" >&2
else
  echo "Authenticated GitHub API returned the latest heartleo/zlib release." >&2
fi

node -e '
  const fs = require("fs");
  const current = JSON.parse(fs.readFileSync("zlib-version.json", "utf8")).version;
  const rel = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const rawTag = String(rel.tag_name || "").trim();
  const candidate = rawTag.replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(candidate)) {
    throw new Error("Invalid candidate semver tag: " + rawTag);
  }
  const parse = (v) => v.split(".").map(Number);
  const [cMaj, cMin, cPat] = parse(current);
  const [nMaj, nMin, nPat] = parse(candidate);
  const isNewer =
    nMaj > cMaj ||
    (nMaj === cMaj && nMin > cMin) ||
    (nMaj === cMaj && nMin === cMin && nPat > cPat);
  const out = process.env.GITHUB_OUTPUT;
  const changed = isNewer ? "true" : "false";
  fs.appendFileSync(out, "current=" + current + "\n");
  fs.appendFileSync(out, "latest=" + candidate + "\n");
  fs.appendFileSync(out, "changed=" + changed + "\n");
  console.log("current=" + current + " latest=" + candidate + " changed=" + changed);
' "${api_body}"
