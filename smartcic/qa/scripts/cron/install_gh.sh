#!/usr/bin/env bash
# 裝 gh（GitHub 命令列）：讀 issue、讀前端 commit 用。setup.sh 會叫；可重複跑，版本對就跳過。
# 裝在 $HERMES_HOME/.local/bin：容器重建還在，排程、辦公室外掛的 PATH 都有它。token 是 qa profile .env 的 GH_TOKEN（gh 自己會讀）。
# 換版本：改 ver 和兩個 sha256（release 頁的 gh_<版本>_checksums.txt）。
set -euo pipefail
ver=2.108.0
case "$(uname -m)" in
  x86_64) arch=amd64; sum=09e70fd99387e52be0194131aafbac111d3404970ccc0a936f77654bba5f691e ;;
  aarch64|arm64) arch=arm64; sum=46bb1b078dc84ce817b6a14dc1eeb3e1d7c7e6c16f61a84b73ed8a2f4466df02 ;;
  *) echo "  ✗ gh 沒有這種機器的版本：$(uname -m)"; exit 1 ;;
esac
bin="${HERMES_HOME:?請先設定 HERMES_HOME}/.local/bin"
if "$bin/gh" --version 2>/dev/null | grep -q "gh version $ver "; then echo "  gh $ver 已有，略過"; exit 0; fi
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
name="gh_${ver}_linux_$arch"
curl -fsSL --retry 3 --connect-timeout 20 -o "$tmp/gh.tgz" "https://github.com/cli/cli/releases/download/v$ver/$name.tar.gz"
echo "$sum  $tmp/gh.tgz" | sha256sum -c --quiet
tar -xzf "$tmp/gh.tgz" -C "$tmp" "$name/bin/gh"
mkdir -p "$bin"
install -m 755 "$tmp/$name/bin/gh" "$bin/gh"
echo "  已裝 gh $ver → $bin/gh"
