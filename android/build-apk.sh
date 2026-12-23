#!/usr/bin/env bash
set -euo pipefail

android_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
manifest="$android_dir/twa-manifest.json"
asset_links="$android_dir/../front/public/.well-known/assetlinks.json"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/.bubblewrap/android_sdk}}"
signing_dir="${DAKHL_SIGNING_DIR:-$HOME/Library/Application Support/Dakhl/signing}"
build_tools="$sdk/build-tools/36.0.0"
keystore="$signing_dir/release.p12"
password_file="$signing_dir/release.password"
output="${1:-Dakhl-release.apk}"

export ANDROID_HOME="$sdk"
: "${JAVA_HOME:?Set JAVA_HOME to your JDK 17 installation}"
export PATH="$JAVA_HOME/bin:$PATH"

if [[ ! -r "$keystore" || ! -r "$password_file" ]]; then
  printf 'Release signing files are missing in %s\n' "$signing_dir" >&2
  exit 1
fi

work_dir="$(mktemp -d "${TMPDIR:-/tmp}/dakhl-android.XXXXXXXX")"
trap 'rm -rf -- "$work_dir"' EXIT

bubblewrap update --manifest="$manifest" --directory="$work_dir" --skipVersionUpgrade

node - "$manifest" "$work_dir" <<'JS'
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const [configFile, project] = process.argv.slice(2);
const config = JSON.parse(readFileSync(configFile, "utf8"));
const source = join(project, "app", "src", "main");

function replaceInFile(file, before, after) {
  const contents = readFileSync(file, "utf8");
  if (!contents.includes(before)) {
    throw new Error(`The Bubblewrap template changed: ${file}`);
  }
  writeFileSync(file, contents.replace(before, after));
}

// Bazaar reads the literal host from DEFAULT_URL. The launcher still opens the PWA start URL.
replaceInFile(
  join(source, "AndroidManifest.xml"),
  'android:name="android.support.customtabs.trusted.DEFAULT_URL"\n                android:value="@string/launchUrl"',
  `android:name="android.support.customtabs.trusted.DEFAULT_URL"\n                android:value="${new URL(config.fullScopeUrl).origin}/"`,
);
replaceInFile(
  join(source, "java", ...config.packageId.split("."), "LauncherActivity.java"),
  "Uri uri = super.getLaunchingUrl();",
  [
    "Uri uri = super.getLaunchingUrl();",
    "        if (getIntent().getData() == null) {",
    "            uri = Uri.parse(getString(R.string.launchUrl));",
    "        }",
  ].join("\n"),
);
JS

(
  cd "$work_dir"
  ./gradlew --no-daemon :app:assembleRelease "${@:2}"
)

"$build_tools/zipalign" -f -P 16 4 \
  "$work_dir/app/build/outputs/apk/release/app-release-unsigned.apk" "$work_dir/aligned.apk"
alias_name="$(node -p 'require(process.argv[1]).signingKey.alias' "$manifest")"
"$build_tools/apksigner" sign --ks "$keystore" --ks-key-alias "$alias_name" \
  --ks-pass "file:$password_file" --out "$work_dir/signed.apk" "$work_dir/aligned.apk"

"$build_tools/apksigner" verify --verbose --print-certs "$work_dir/signed.apk" > "$work_dir/signature.txt"
node - "$manifest" "$asset_links" "$work_dir/signature.txt" <<'JS'
const { readFileSync } = require("node:fs");
const [manifest, assetLinks, signature] = process.argv.slice(2);
const { packageId } = JSON.parse(readFileSync(manifest, "utf8"));
const links = JSON.parse(readFileSync(assetLinks, "utf8"));
const digest = readFileSync(signature, "utf8")
  .match(/^Signer #1 certificate SHA-256 digest: ([0-9a-f]{64})$/m)?.[1];
const matchingLink = links.find(({ relation, target }) =>
  relation.includes("delegate_permission/common.handle_all_urls") &&
  target.namespace === "android_app" &&
  target.package_name === packageId &&
  target.sha256_cert_fingerprints.some(
    (fingerprint) => fingerprint.replaceAll(":", "").toLowerCase() === digest,
  ),
);
const bazaarLink = links.find(({ relation, target }) =>
  relation.includes("check_validation") &&
  target.namespace === "cafebazaar_twa" &&
  target.package_name === packageId,
);
if (!matchingLink || !bazaarLink) {
  throw new Error("The APK signing certificate or package does not match assetlinks.json");
}
JS
cp "$work_dir/signed.apk" "$output"
printf 'Signed APK: %s\n' "$output"
