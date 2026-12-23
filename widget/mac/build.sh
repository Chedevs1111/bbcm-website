#!/bin/zsh
# Builds "BBM Legal Widget.app" into the folder given. Second argument "test" makes a build that only talks to localhost.
set -e
cd ${0:a:h}; app="$1/BBM Legal Widget.app"; id=africa.bbm.widget; flags=(-O); agent=true; extra=
if [[ $2 == test ]]; then app="$1/BBM Widget Test.app"; id=$id.test; flags=(-Onone -D TESTING); agent=false; extra='<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>'; fi
mkdir -p "$app/Contents/MacOS"
cat > "$app/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>$id</string><key>CFBundleName</key><string>${app:t:r}</string><key>CFBundleExecutable</key><string>widget</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundleVersion</key><string>1</string><key>LSMinimumSystemVersion</key><string>26.0</string><key>LSUIElement</key><$agent/>$extra</dict></plist>
P
swiftc -swift-version 5 -target arm64-apple-macosx26.0 $flags main.swift -o "$app/Contents/MacOS/widget"
codesign --force --sign - "$app"
echo "$app"
