#!/bin/bash
# Deploy MC AFK bot (Mineflayer direct connect) on a Linux sandbox.
# Portable Node install only; no Java, no protocol proxy.
# Usage: MC_HOST=<host> MC_PORT=<port> ./deploy.sh
set -eu
cd "$(dirname "$0")"
ARCH=$(uname -m)
case "$ARCH" in
  x86_64) NODE_ARCH=x64 ;;
  aarch64|arm64) NODE_ARCH=arm64 ;;
  *) echo "unsupported arch $ARCH"; exit 1 ;;
esac
if [ ! -d node ]; then
  curl -L --fail -o node.tar.gz "https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-${NODE_ARCH}.tar.gz"
  mkdir -p node
  tar -xzf node.tar.gz -C node --strip-components=1
  rm -f node.tar.gz
fi
export PATH="$PWD/node/bin:$PATH"
node --version
npm install --omit=dev
node --check bot.js
cat > start-bot.sh <<EOF
#!/bin/sh
cd "\$(dirname "\$0")"
MC_HOST=${MC_HOST:-localhost} MC_PORT=${MC_PORT:-25565} MC_USERNAME=${MC_USERNAME:-Steve} MC_AUTH=offline MC_VERSION=${MC_VERSION:-26.1} exec ./node/bin/node bot.js
EOF
chmod +x start-bot.sh
echo DEPLOY_READY
