#!/bin/bash
# Deploy MC AFK bot + ViaProxy on a Linux sandbox (portable installs only)
# Usage: MC_BACKEND=<server-host:port> ./deploy.sh
set -eu
cd "$(dirname "$0")"
ARCH=$(uname -m)
echo "arch=$ARCH"
case "$ARCH" in
  x86_64) JRE_ARCH=x64; NODE_ARCH=x64 ;;
  aarch64|arm64) JRE_ARCH=aarch64; NODE_ARCH=arm64 ;;
  *) echo "unsupported arch $ARCH"; exit 1 ;;
esac
mkdir -p viaproxy
cd viaproxy
if [ ! -f ViaProxy.jar ]; then
  curl -L --fail -o ViaProxy.jar https://github.com/ViaVersion/ViaProxy/releases/download/v3.5.1/ViaProxy-3.5.1.jar
fi
echo "d2e5a69bea90e3b5d9e1c8be182070f9af22b008d1ba2ddae998bd3961be660c  ViaProxy.jar" | sha256sum -c -
if [ ! -d jre ]; then
  curl -L --fail -o jre.tar.gz "https://api.adoptium.net/v3/binary/latest/25/ga/linux/${JRE_ARCH}/jre/hotspot/normal/eclipse"
  mkdir -p jre && tar xzf jre.tar.gz -C jre --strip-components=1
fi
./jre/bin/java -version
cd ..
if [ ! -d node ]; then
  NODE_VER=v22.14.0
  curl -L --fail -o node.tar.gz "https://nodejs.org/dist/${NODE_VER}/node-${NODE_VER}-linux-${NODE_ARCH}.tar.gz"
  mkdir -p node && tar xzf node.tar.gz -C node --strip-components=1
fi
./node/bin/node --version
if [ ! -d node_modules ]; then
  ./node/bin/npm install --no-audit --no-fund
fi
./node/bin/node --check bot.js && echo SYNTAX_OK
cat > start-viaproxy.sh <<'EOS'
#!/bin/bash
cd "$(dirname "$0")/viaproxy"
exec ./jre/bin/java -Xmx512M -jar ViaProxy.jar cli \
  --bind-address 127.0.0.1:25568 \
  --backend-address "${MC_BACKEND:-127.0.0.1:25565}" \
  --backend-version "${MC_BACKEND_VERSION:-26.4.1}" \
  --auth-method NONE
EOS
cat > start-bot.sh <<'EOS'
#!/bin/bash
cd "$(dirname "$0")"
export MC_HOST=127.0.0.1 MC_PORT=25568 MC_USERNAME="${MC_USERNAME:-AFK_Bot}" MC_AUTH=offline MC_VERSION="${MC_VERSION:-26.1}"
exec ./node/bin/node bot.js
EOS
chmod +x start-viaproxy.sh start-bot.sh
echo DEPLOY_READY
