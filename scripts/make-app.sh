#!/bin/sh
# macOS：把编好的外壳包成一个能双击、能拖进「应用程序」的 MaxChemic.app（放在 shell/target/release/）。
# 没签名：第一次打开要在访达里右键 → 打开。build.sh 最后会自己调它。
set -e
cd "$(dirname "$0")/.."
exe="shell/target/release/MaxChemic"
[ -x "$exe" ] || { echo "外壳还没编译：先跑 sh scripts/build.sh"; exit 1; }
app="shell/target/release/MaxChemic.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$exe" "$app/Contents/MacOS/MaxChemic"
cp shell/icons/icon.icns "$app/Contents/Resources/icon.icns"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>MaxChemic</string>
  <key>CFBundleDisplayName</key><string>智能流程控制系统</string>
  <key>CFBundleIdentifier</key><string>com.aevumlabyrex.maxchemic</string>
  <key>CFBundleExecutable</key><string>MaxChemic</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>0.1.0</string>
  <key>LSMinimumSystemVersion</key><string>10.15</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
</dict>
</plist>
PLIST
echo "包好了：$PWD/$app"
