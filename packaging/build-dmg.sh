#!/bin/sh
# Builds the small download: Deepfall.app (dual-architecture panel with the
# onboarding, install.sh, the plugin package and its SHA256SUMS) plus an
# Applications link, in Deepfall-<version>.dmg. The onboarding installs the
# rest on first open with the same install.sh the terminal route uses. Only
# this app carries the Sparkle updater (npm drops the framework's symbolic links)
# and DSH's window border and pointer animator, which DSH's npm package ships as
# source only.
#   sh packaging/build-dmg.sh [--out <dir>] [--notarize-profile <profile>]
#                             [--feed-url <https url>] [--public-ed-key <key>]
#                             [--trial-url <https url>]
# --feed-url and --public-ed-key replace SUFeedURL and SUPublicEDKey in the
# dmg's app only; native/Info.plist keeps the public defaults. --trial-url is the
# invite trial's server: it goes into the dmg's app and into the plugin package both,
# so the release's .tgz has to be the one this makes. Without it there is no trial.
# DEEPFALL_SIGN_IDENTITY picks the certificate; without it the first
# "Developer ID Application" identity in the keychain is used, else an ad-hoc
# signature that other Macs block. The notary profile is a keychain item made
# once with `xcrun notarytool store-credentials`; no credential is read here.
set -eu
cd "$(dirname "$0")/.."
out=dist; profile=""; feed=""; edkey=""; trial=""
while [ $# -gt 0 ]; do
  case "$1" in
  --out) out="${2:?}"; shift 2 ;;
  --notarize-profile) profile="${2:?}"; shift 2 ;;
  --feed-url) feed="${2:?}"; shift 2 ;;
  --public-ed-key) edkey="${2:?}"; shift 2 ;;
  --trial-url) trial="${2:?}"; shift 2 ;;
  *) echo "用法：build-dmg.sh [--out <目录>] [--notarize-profile <档案名>] [--feed-url <https 地址>] [--public-ed-key <公钥>] [--trial-url <https 地址>]" >&2; exit 2 ;;
  esac
done
fail() { echo "打包中止：$*" >&2; exit 1; }
case "$feed" in ""|https://*) ;; *) fail "--feed-url 必须是 https 地址。" ;; esac
case "$trial" in ""|https://*) ;; *) fail "--trial-url 必须是 https 地址。" ;; esac
export DEEPFALL_BUILD_TRIAL_URL="$trial"
version=$(node -p 'require("./package.json").version')
id="${DEEPFALL_SIGN_IDENTITY:-$(security find-identity -v -p codesigning | awk '/"Developer ID Application: / { print $2; exit }')}"
if [ -n "$id" ]; then export DEEPFALL_SIGN_IDENTITY="$id"
else unset DEEPFALL_SIGN_IDENTITY; echo "没有找到 Developer ID Application 证书，改用临时签名：别的 Mac 上会被系统拦截。" >&2
fi
[ -z "$profile" ] || [ -n "$id" ] || fail "公证需要 Developer ID 签名。"

# The plugin package carries the panel as lib/panel-bundle, with no .app suffix
# so Spotlight and Launchpad list only the installed Deepfall.app; it is signed
# with the same identity as the app in the dmg, so the microphone grant belongs to one app.
npm run build --silent
stage=$(mktemp -d); work=$(mktemp -d); trap 'rm -rf "$stage" "$work"' EXIT
app="$stage/Deepfall.app"; res="$app/Contents/Resources"
codesign --verify --deep --strict lib/panel-bundle || fail "面板签名校验不通过。"
ditto lib/panel-bundle "$app"
[ -f "$res/AppIcon.icns" ] || fail "应用图标缺失。"
npm pack --silent --pack-destination "$res" >/dev/null
cp packaging/install.sh "$res/"
(cd "$res" && shasum -a 256 dsh-flash-control-*.tgz >SHA256SUMS)

# Sparkle, pinned and checked, cached outside the repository. After npm pack, the
# same sources are compiled again with the updater, linked to the framework the
# app carries; this binary never goes back into lib/panel-bundle.
sparkle_version=2.11.0
sparkle_sha=34940e60a4f8a0b1c3bcbb8a6ecc15a0708b55d0b667e9a3bfc732df354bb89e
sparkle="$HOME/Library/Caches/deepfall-build/Sparkle-$sparkle_version"
if [ ! -d "$sparkle/Sparkle.framework" ]; then
  curl -fsSL -o "$work/sparkle.tar.xz" "https://github.com/sparkle-project/Sparkle/releases/download/$sparkle_version/Sparkle-$sparkle_version.tar.xz" || fail "下载 Sparkle 失败。"
  echo "$sparkle_sha  $work/sparkle.tar.xz" | shasum -a 256 -c - >/dev/null || fail "Sparkle 下载包摘要不符。"
  mkdir -p "$sparkle.tmp" && tar -xJf "$work/sparkle.tar.xz" -C "$sparkle.tmp" && mv "$sparkle.tmp" "$sparkle" || fail "Sparkle 解包失败。"
fi
sh packaging/compile-panel.sh "$work/Deepfall" -D DEEPFALL_SPARKLE -F "$sparkle" -framework Sparkle -Xlinker -rpath -Xlinker @executable_path/../Frameworks
mv "$work/Deepfall" "$app/Contents/MacOS/Deepfall"
fw="$app/Contents/Frameworks/Sparkle.framework"
mkdir -p "$app/Contents/Frameworks" && ditto "$sparkle/Sparkle.framework" "$fw"
# Sparkle's XPC services are for sandboxed apps only.
rm -rf "$fw/XPCServices" "$fw/Versions/B/XPCServices"
# Sparkle's MIT notice travels with the app that carries it.
cp third-party/LICENSE.Sparkle "$res/LICENSE.Sparkle"
# DSH's border and pointer animator, built by its own script for both architectures
# from the sources of the host version the package names. bin/deepfall copies it
# into that host package, the one place dsh-cua-animations looks for it.
anim=node_modules/@deepseek-ai/dsh-cua-animations
[ "$(node -p 'require(process.argv[1]).version' "./$anim/package.json")" = "$(node -p 'require("./package.json").engines.dsh')" ] ||
  fail "动画源码与 DSH 宿主版本不一致，先 npm install。"
for a in arm64 x64; do node "$anim/native/build.mjs" --arch $a --output-directory "$work/animator-$a" >/dev/null || fail "动画程序编译失败（${a}）。"; done
mkdir -p "$app/Contents/Helpers"
lipo -create "$work/animator-arm64/dsh-cua-animator" "$work/animator-x64/dsh-cua-animator" -output "$app/Contents/Helpers/dsh-cua-animator"
cp "$work/animator-arm64/WindowBorder.metal" "$res/WindowBorder.metal"
cp third-party/LICENSE.DSH "$res/LICENSE.DSH"
[ -z "$feed" ] || /usr/libexec/PlistBuddy -c "Set :SUFeedURL $feed" "$app/Contents/Info.plist"
[ -z "$edkey" ] || /usr/libexec/PlistBuddy -c "Set :SUPublicEDKey $edkey" "$app/Contents/Info.plist"
# Inside out, never --deep; Sparkle's helpers and the animator get no entitlements of the app.
for part in "$fw/Versions/B/Autoupdate" "$fw/Versions/B/Updater.app" "$fw" "$app/Contents/Helpers/dsh-cua-animator"; do
  if [ -n "$id" ]; then codesign --force --options runtime --timestamp --sign "$id" "$part"
  else codesign --force --sign - "$part"; fi
done
if [ -n "$id" ]; then
  codesign --force --options runtime --timestamp --entitlements native/Deepfall.entitlements --sign "$id" "$app"
else
  codesign --force --sign - "$app"
fi
codesign --verify --deep --strict "$app" || fail "应用签名校验不通过。"
ln -s /Applications "$stage/Applications"

mkdir -p "$out"; dmg="$out/Deepfall-$version.dmg"; rm -f "$dmg"
hdiutil create -quiet -volname Deepfall -srcfolder "$stage" -fs HFS+ -format ULMO -ov "$dmg"
[ -z "$id" ] || codesign --force --timestamp --sign "$id" "$dmg"
hdiutil verify -quiet "$dmg" || fail "dmg 校验不通过。"

if [ -n "$profile" ]; then
  echo "提交苹果公证（通常 1～3 分钟）…"
  result=$(xcrun notarytool submit "$dmg" --keychain-profile "$profile" --wait --output-format json) || fail "公证提交失败：$result"
  echo "$result" | grep -q '"status":"Accepted"' ||
    fail "公证没有通过：${result}（用 xcrun notarytool log <编号> --keychain-profile $profile 查看原因）"
  xcrun stapler staple "$dmg"
  spctl -a -vv -t open --context context:primary-signature "$dmg"
elif [ -n "$id" ]; then
  team=$(codesign -dv "$app" 2>&1 | sed -n 's/^TeamIdentifier=//p')
  echo "未公证：别的 Mac 首次打开会被拦。公证凭据只需在本机存一次："
  echo "  xcrun notarytool store-credentials deepfall --apple-id <Apple ID> --team-id $team"
  echo "然后运行：sh packaging/build-dmg.sh --notarize-profile deepfall"
fi
echo "已生成 ${dmg}（$(stat -f %z "$dmg") 字节）"
shasum -a 256 "$dmg"
