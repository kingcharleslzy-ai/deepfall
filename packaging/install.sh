#!/bin/sh
# Deepfall one-step installer for macOS; no administrator rights needed.
#   curl -fsSL <release>/install.sh | sh                 the latest release
#   DEEPFALL_VERSION=x.y.z sh install.sh                  one release
#   curl -fsSL <release>/install.sh | sh -s -- --setup-key    set or replace the private API key
#   sh install.sh --tgz <dsh-flash-control-x.y.z.tgz>     a local package (checked
#                                                         against a SHA256SUMS beside it, if any)
#   --from-app   run by Deepfall.app's onboarding: prints DEEPFALL_PROGRESS:<pct>:<step>
#                lines, installs this build's Deepfall.app only when no Applications folder
#                has it, and stops before the login item, which the onboarding writes
#                once the user has chosen an account.
# DEEPFALL_LANG=en: everything said here is in English instead of Chinese.
# DEEPFALL_KEYCHAIN_SERVICE, when set, names the keychain item holding the model
# key; only the name is stored, the key is read by the host at start.
# Node and the npm packages come from the official sources or npmmirror's public copy, whichever answers first;
# DEEPFALL_MIRROR=official or npmmirror names the one tried first. Either way the other is tried when one fails,
# and every file is checked: Node by its published SHA-256, each package by the sha512 in the package's lockfile.
# Wrapped in a function so `curl | sh` reads the whole script before running it.
main() {
set -eu
export DEEPFALL_LANG="${DEEPFALL_LANG:-zh}" # bin/deepfall answers in the same language
say() { if [ "${DEEPFALL_LANG:-}" = en ]; then printf '%s\n' "$2"; else printf '%s\n' "$1"; fi; }
repo="${DEEPFALL_REPO:-https://github.com/kingcharleslzy-ai/deepfall}"
root="$HOME/Library/Application Support/Deepfall"
# An upgrade keeps the login item's folders, unless this run names its own.
plist="${LAUNCH_AGENTS_DIR:-$HOME/Library/LaunchAgents}/app.deepfall.host.plist"
old() { plutil -extract "EnvironmentVariables.$1" raw -o - "$plist" 2>/dev/null || true; }
: "${DEEPFALL_HOME:=$(old DEEPFALL_HOME)}" "${DEEPFALL_HOST:=$(old DEEPFALL_HOST)}" "${DAILY_DSH_HOME:=$(old DAILY_DSH_HOME)}"
export DEEPFALL_HOME="${DEEPFALL_HOME:-$root/home}" DEEPFALL_HOST="${DEEPFALL_HOST:-$root/host}"
[ -z "$DAILY_DSH_HOME" ] || export DAILY_DSH_HOME
apps="${DEEPFALL_APPS_DIR:-$HOME/Applications}"
tgz=""
setup_key=no
from_app=no
while [ $# -gt 0 ]; do
  case "$1" in
  --tgz) tgz="${2:?}"; shift 2 ;;
  --version) DEEPFALL_VERSION="${2:?}"; shift 2 ;;
  --setup-key) setup_key=yes; shift ;;
  --from-app) from_app=yes; shift ;;
  *) say "用法：install.sh [--version x.y.z | --tgz <安装包>] [--setup-key]" "Usage: install.sh [--version x.y.z | --tgz <package>] [--setup-key]" >&2; exit 2 ;;
  esac
done
# A failure after the hosts were swapped puts the old one back. Like progress, it takes the line in both languages.
fail() { [ -z "${old_host:-}" ] || [ ! -d "$old_host" ] || { rm -rf "$DEEPFALL_HOST"; mv "$old_host" "$DEEPFALL_HOST"; }; say "安装中止：$1" "Installation stopped: $2" >&2; exit 1; }
progress() { [ "$from_app" = no ] || echo "DEEPFALL_PROGRESS:$1:$(say "$2" "$3")"; }
# Once this release's Node is the one the host runs on, earlier node-v* folders beside it go; any other Node, never.
prune() { [ "$node" = "$runtime/bin/node" ] || return 0; for d in "$root"/node-v*; do [ "$d" = "$runtime" ] || [ ! -d "$d" ] || rm -rf "$d" || true; done; }

progress 5 "检查系统" "Checking your Mac"

# 1. macOS 15.4+ and a Node that package.json's engines accept.
[ "$(uname -s)" = Darwin ] || fail "Deepfall 只支持 macOS。" "Deepfall for Mac needs macOS."
os=$(sw_vers -productVersion); major=${os%%.*}; minor=${os#*.}; minor=${minor%%.*}
[ "$major" -gt 15 ] || { [ "$major" -eq 15 ] && [ "$minor" -ge 4 ]; } || fail "需要 macOS 15.4 或更新版本（当前 ${os}）。" "Deepfall needs macOS 15.4 or later (this Mac has ${os})."
work=$(mktemp -d); trap 'rm -rf "$work" "${new:-}"' EXIT
# Node's published SHASUMS256.txt.
case $(uname -m) in
  arm64) arch=arm64; sha=61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515 ;;
  x86_64) arch=x64; sha=e03baed9ebdf74d98987bff133984d3546458ace517fe6669c6e995ff0c61a32 ;;
  *) fail "不支持的 Mac 架构。" "Deepfall doesn't run on this kind of Mac." ;;
esac
# The two sources, ordered by which starts sending the first 64 KB of a real file first (neither within 4 s: as given).
# Only an order: the download itself still tries the other.
order() {
  case "${DEEPFALL_MIRROR:-auto}" in official) echo "$1 $2"; return ;; npmmirror) echo "$2 $1"; return ;; esac
  rm -f "$work/won"
  ( curl -fsL -r 0-65535 --max-time 4 -o /dev/null "$1$3" && echo "$1 $2" >>"$work/won" ) & a=$!
  ( curl -fsL -r 0-65535 --max-time 4 -o /dev/null "$2$3" && echo "$2 $1" >>"$work/won" ) & b=$!
  i=0; while [ $i -lt 42 ] && [ ! -s "$work/won" ] && { kill -0 $a || kill -0 $b; } 2>/dev/null; do sleep 0.1; i=$((i + 1)); done
  kill $a $b 2>/dev/null || true; wait $a $b 2>/dev/null || true
  head -1 "$work/won" 2>/dev/null | grep . || echo "$1 $2"
}
node=""
version=26.15.1
runtime="$root/node-v$version"
for n in "${DEEPFALL_NODE_DIR:+$DEEPFALL_NODE_DIR/node}" "$runtime/bin/node" "$(command -v node || true)" \
         /opt/homebrew/opt/node@26/bin/node /usr/local/opt/node@26/bin/node; do
  [ -n "$n" ] && [ -x "$n" ] && { [ -x "$(dirname "$n")/npm" ] || command -v npm >/dev/null; } &&
    "$n" -e 'const [a,b,c]=process.versions.node.split(".").map(Number)
    process.exit(a===24&&(b>22||b===22&&c>=3)||a>26||a===26&&(b>13||b===13&&c>=1)?0:1)' && { node="$n"; break; }
done
progress 10 "准备运行环境" "Getting Node.js ready"
if [ -z "$node" ]; then
  # Keep this private runtime off the user's PATH. Each source at most twice, resuming what the attempt before left;
  # a file that fails the check goes, and the next attempt starts from zero.
  say "正在为 Deepfall 安装独立 Node.js ${version}（含 npm）…" "Installing Deepfall's own Node.js ${version} (with npm)…"
  f="v$version/node-v$version-darwin-$arch.tar.gz"; got=no
  sources=$(order https://nodejs.org/dist https://npmmirror.com/mirrors/node "/$f")
  for base in $sources $sources; do
    curl -fsSL --connect-timeout 15 --speed-limit 4096 --speed-time 20 -C - "$base/$f" -o "$work/node.tgz" ||
      { [ $? -ne 33 ] || rm -f "$work/node.tgz"; continue; }
    (cd "$work" && echo "$sha  node.tgz" | shasum -a 256 -c - >/dev/null 2>&1) && { got=yes; break; }
    rm -f "$work/node.tgz"
  done
  [ "$got" = yes ] || fail "无法下载 Node.js（官方源和国内镜像都没成功），可从 nodejs.org 安装 Node.js $version 后重试。" "Node.js wouldn't download, from the official site or the backup mirror. You can install Node.js $version from nodejs.org, then try again."
  mkdir -p "$root" "$work/node"
  tar -xzf "$work/node.tgz" --strip-components 1 -C "$work/node"
  [ ! -e "$runtime" ] || fail "已有的运行时无法使用，请检查 ${runtime}。" "The Node.js that's already there doesn't work. Check $runtime."
  mv "$work/node" "$runtime"
  node="$runtime/bin/node"
fi
export DEEPFALL_NODE_DIR="$(dirname "$node")" PATH="$(dirname "$node"):$PATH"

# 2. The package, checked against the release's SHA256SUMS. Kept: the profile installs from it.
progress 35 "校验 Deepfall 安装包" "Checking the Deepfall package"
if [ -z "$tgz" ]; then
  if [ -n "${DEEPFALL_VERSION:-}" ]; then url="$repo/releases/download/v$DEEPFALL_VERSION"; else url="$repo/releases/latest/download"; fi
  say "下载 Deepfall 安装包…" "Downloading the Deepfall package…"
  curl -fsSL --connect-timeout 15 --retry 2 --speed-limit 1024 --speed-time 60 "$url/SHA256SUMS" -o "$work/SHA256SUMS" || fail "下载校验文件失败：$url/SHA256SUMS" "The checksum file wouldn't download: $url/SHA256SUMS"
  name=$(awk '$2 ~ /^dsh-flash-control-.*\.tgz$/ { print $2; exit }' "$work/SHA256SUMS")
  [ -n "$name" ] || fail "校验文件里没有安装包。" "The checksum file lists no package."
  curl -fsSL --connect-timeout 15 --retry 2 --speed-limit 1024 --speed-time 60 "$url/$name" -o "$work/$name" || fail "下载安装包失败：$url/$name" "The package wouldn't download: $url/$name"
  tgz="$work/$name"
else
  [ -f "$tgz" ] || fail "找不到安装包：$tgz" "Can't find the package: $tgz"
  tgz="$(cd "$(dirname "$tgz")" && pwd -P)/$(basename "$tgz")"; name=$(basename "$tgz")
  [ -f "$(dirname "$tgz")/SHA256SUMS" ] && cp "$(dirname "$tgz")/SHA256SUMS" "$work/" && cp "$tgz" "$work/"
fi
if [ -f "$work/SHA256SUMS" ]; then
  (cd "$work" && awk -v n="$name" '$2 == n' SHA256SUMS | shasum -a 256 -c -) || fail "安装包校验不通过，已停止。" "The package didn't pass the check."
fi
mkdir -p "$DEEPFALL_HOME/packages"
cp "$tgz" "$DEEPFALL_HOME/packages/$name"; tgz="$DEEPFALL_HOME/packages/$name"

# 3. The DSH host at the exact version the package names, with the pnpm `dsh plugin` drives. A healthy one is kept,
# however it was installed, so an upgrade of the plugin alone needs no network. Otherwise the new one is made ready
# from the package's lockfile in a folder of its own beside it, checked, and only then swapped in, once the running
# host has stopped; the old one comes back if anything after that fails.
tar -xzf "$tgz" -C "$work" package/package.json
tar -xzf "$tgz" -C "$work" package/packaging/runtime 2>/dev/null || true
dsh=$(node -p 'require(process.argv[1]).engines.dsh' "$work/package/package.json")
# What a host folder lacks: npm may end well without an optional package that failed to download.
missing() {
  for f in @deepseek-ai/dsh/lib/bin.js .bin/dsh .bin/pnpm @deepseek-ai/dsh-cua-macos/native/bin/darwin-$arch/current.json \
    @deepseek-ai/node-addon-system-darwin-$arch/package.json @deepseek-ai/libreoffice-kit-darwin-$arch/package.json \
    @deepseek-ai/dsh-speech-to-text-deepseek/package.json; do [ -e "$1/node_modules/$f" ] || echo "$f"; done
  [ "$(node -p 'require(process.argv[1]).version' "$1/node_modules/@deepseek-ai/dsh/package.json" 2>/dev/null)" = "$dsh" ] || echo "DSH $dsh"
  [ "$(node -p 'require(process.argv[1]).version' "$1/node_modules/pnpm/package.json" 2>/dev/null)" = 11.29.1 ] || echo "pnpm 11.29.1"
  # The library DSH reaches the other vendors through moves on its own: the lockfile's version, when the package has one.
  want=$(node -p 'require(process.argv[1]).packages["node_modules/@earendil-works/pi-ai"].version' "$work/package/packaging/runtime/package-lock.json" 2>/dev/null) || return 0
  [ "$(node -p 'require(process.argv[1]).version' "$1/node_modules/@earendil-works/pi-ai/package.json" 2>/dev/null)" = "$want" ] || echo "pi-ai $want"
}
progress 45 "安装专属 DSH 后台" "Installing Deepfall's background service"
if [ -z "$(missing "$DEEPFALL_HOST")" ]; then
  say "DSH 宿主 ${dsh} 已安装，跳过下载。" "DSH ${dsh} is already installed, so nothing to download."
else
  say "安装 DSH 宿主 ${dsh}…" "Installing DSH ${dsh}…"
  parent=$(mkdir -p "$(dirname "$DEEPFALL_HOST")" && cd "$(dirname "$DEEPFALL_HOST")" && pwd -P)
  new=$(mktemp -d "$parent/.deepfall-host.XXXXXX")
  spec="$work/package/packaging/runtime"
  # Each source once, with one short retry; the second reuses what the first downloaded, from npm's cache.
  for registry in $(order https://registry.npmjs.org https://registry.npmmirror.com /pnpm/-/pnpm-11.29.1.tgz); do
    say "从 ${registry#https://} 下载…" "Downloading from ${registry#https://}…"
    set -- --prefix "$new" --registry "$registry/" --fetch-retries=1 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=5000 \
      --loglevel=error --no-update-notifier --no-fund --no-audit
    # A package older than the lockfile: the host as it was installed before.
    if [ -f "$spec/package-lock.json" ]; then cp "$spec/package.json" "$spec/package-lock.json" "$new/" && npm ci "$@" --replace-registry-host=always </dev/null
    else npm install "$@" "@deepseek-ai/dsh@$dsh" pnpm@11.29.1 </dev/null; fi && got=yes || got=no
    lacking=$(missing "$new"); [ -n "$lacking" ] || break
    say "这个源没装好，换另一个源…" "That one didn't work. Trying the other source…"
  done
  [ -z "$lacking" ] || [ "$got" = yes ] || fail "后台组件没下载下来（官方源和国内镜像都没成功），已下载的部分留在 npm 缓存里，请检查网络后重试。" "The background service wouldn't download, from the official site or the backup mirror. What's already downloaded is kept. Check your internet connection and try again."
  [ -z "$lacking" ] || fail "后台组件没装全（缺 $(echo $lacking)），请检查网络后重试。" "Parts of the background service are missing ($(echo $lacking)). Check your internet connection and try again."
fi
# A running host stops before its files change.
pkg="$DEEPFALL_HOME/profiles/deepfall/node_modules/dsh-flash-control"
if [ -x "$pkg/bin/deepfall" ]; then
  # Installed before there was a language to choose: this Mac's Deepfall stays Chinese. Deepfall.app settles its own.
  [ "$from_app" = yes ] || defaults read app.deepfall.panel lang >/dev/null 2>&1 || defaults write app.deepfall.panel lang zh || true
  up() { DEEPFALL_LANG=zh "$pkg/bin/deepfall" status | grep -q '^宿主：运行中'; }
  "$pkg/bin/deepfall" stop >/dev/null || true
  i=0; while up && [ $i -lt 20 ]; do sleep 0.5; i=$((i + 1)); done
  if up; then fail "Deepfall 后台 10 秒内没有退出，插件没有替换；请先退出 Deepfall 再重试。" "Deepfall didn't quit within 10 seconds, so nothing was replaced. Quit Deepfall, then try again."; fi
fi
if [ -n "${new:-}" ]; then
  [ ! -e "$DEEPFALL_HOST" ] || { mv "$DEEPFALL_HOST" "$DEEPFALL_HOST.old.$$" && old_host="$DEEPFALL_HOST.old.$$"; }
  mv "$new" "$DEEPFALL_HOST" || fail "新后台换不进 $DEEPFALL_HOST" "Couldn't move the new background service to $DEEPFALL_HOST"
  new=""
fi
say "安装 Deepfall 插件…" "Installing Deepfall…"
progress 80 "安装 Deepfall 插件" "Installing Deepfall"
# pnpm takes an installed copy of the same version as up to date even with files missing, so a
# reinstall of that version, or of a copy missing its version file, unpacks it afresh.
[ -f "$pkg/package.json" ] && [ "$(node -p 'require(process.argv[1]).version' "$pkg/package.json" 2>/dev/null)" != \
  "$(node -p 'require(process.argv[1]).version' "$work/package/package.json")" ] || rm -rf "$pkg"
PATH="$DEEPFALL_HOST/node_modules/.bin:$PATH" DSH_HOME="$DEEPFALL_HOME" \
  dsh plugin --profile deepfall add "$tgz" --config.update-notifier=false </dev/null || fail "Deepfall 插件没装上，请检查网络后重试。" "Deepfall didn't install. Check your internet connection and try again."
[ -x "$pkg/bin/deepfall" ] && [ -f "$pkg/lib/index.js" ] || fail "插件没有装好：$pkg" "Deepfall didn't install properly: $pkg"
[ -z "${old_host:-}" ] || { rm -rf "$old_host"; old_host=""; }
# Run from inside the dmg's app: the window border animator it carries goes into the host.
case "$0" in */Contents/Resources/install.sh)
  "$pkg/bin/deepfall" animator "${0%/Contents/Resources/install.sh}" || say "窗口蓝框动画没有装上，不影响操作电脑。" "The blue window border didn't install. Everything else still works." ;;
esac
if [ "$from_app" = yes ]; then
  # The host runs an installed Deepfall.app of this build, the one app the microphone grant goes to;
  # opened straight from the disk image, none is installed yet, so the plugin's own copy goes in.
  v=$(plutil -extract CFBundleVersion raw -o - "$pkg/lib/panel-bundle/Contents/Info.plist" 2>/dev/null) || v=""
  have() { [ "$(plutil -extract CFBundleVersion raw -o - "$1/Contents/Info.plist" 2>/dev/null)" = "$v" ]; }
  have /Applications/Deepfall.app || have "$apps/Deepfall.app" ||
    { mkdir -p "$apps" && rm -rf "$apps/Deepfall.app" && ditto "$pkg/lib/panel-bundle" "$apps/Deepfall.app"; }
  # The running host stopped above and the app starts it again on this Node.
  prune
  echo "DEEPFALL_NODE:$DEEPFALL_NODE_DIR"
  progress 100 "后台已就绪" "All set"
  return 0
fi

# 4. Preserve a previous choice on upgrades. Only the OS prompt sees the key.
if [ -z "${DEEPFALL_KEYCHAIN_SERVICE+x}" ] && [ "$(old DEEPFALL_HOME)" = "$DEEPFALL_HOME" ]; then
  DEEPFALL_KEYCHAIN_SERVICE=$(old DEEPFALL_KEYCHAIN_SERVICE)
fi
if [ "$setup_key" = no ] && [ -z "${DEEPFALL_KEYCHAIN_SERVICE:-}" ] && [ ! -s "${DAILY_DSH_HOME:-$HOME/.dsh}/.credentials.yaml" ]; then
  say "未发现日常 DSH 凭据。可在 https://platform.deepseek.com/api_keys 获取 API Key，或以后重跑安装器并加 --setup-key。" "No DeepSeek key found. Get one at https://platform.deepseek.com/api_keys, or run this installer again later with --setup-key."
  if [ -t 1 ] && ( : </dev/tty ) 2>/dev/null; then
    printf '%s ' "$(say "现在将 DeepSeek API Key 存入本机钥匙串？[y/N]" "Save a DeepSeek API key in your keychain now? [y/N]")" >/dev/tty
    IFS= read -r answer </dev/tty || answer=
    case "$answer" in y|Y|yes|YES) setup_key=yes ;; esac
  fi
fi
if [ "$setup_key" = yes ]; then
  say "请在钥匙串提示中输入 DeepSeek API Key，输入时不会显示字符。" "Type or paste your DeepSeek API key when asked, then press Return. Nothing shows while you type."
  DEEPFALL_KEYCHAIN_SERVICE=app.deepfall.api-key
  /usr/bin/security add-generic-password -U -a Deepfall -s "$DEEPFALL_KEYCHAIN_SERVICE" -w </dev/tty ||
    fail "未能保存密钥。请在终端重跑安装器并加 --setup-key。" "Your key wasn't saved. Run this installer again in Terminal with --setup-key."
fi
export DEEPFALL_KEYCHAIN_SERVICE

# 5. Deepfall.app for Finder and Spotlight, then the login item, which starts the host.
mkdir -p "$apps"
rm -rf "$apps/Deepfall.app"
ditto "$pkg/lib/panel-bundle" "$apps/Deepfall.app"
codesign --verify --deep --strict "$apps/Deepfall.app" 2>/dev/null || fail "Deepfall.app 签名校验不通过：$apps/Deepfall.app" "Deepfall.app didn't pass its signature check: $apps/Deepfall.app"
"$pkg/bin/deepfall" install
"$pkg/bin/deepfall" start
prune
say "安装完成。也可以双击“应用程序”里的 Deepfall 呼出小窗；首次使用请点顶部菜单栏的 Deepfall 图标，在“设置… › 系统权限”里把没开的打开。" \
  "All set. You can also open Deepfall from your Applications folder. The first time, open Settings › Permissions from its menu bar icon and allow what's off."
}
main "$@"
