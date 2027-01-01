# mc-afk-bot

无 GUI 的 Minecraft 挂机 bot（Java 版），基于
[Mineflayer](https://github.com/PrismarineJS/mineflayer) 直连服务器，
以真实玩家身份占位保活。代码为原创实现，仅把 Mineflayer 作为依赖库使用，
不是 Mineflayer 官方仓库的 fork。

当前部署：两台 Vanilla 26.1 离线服各一个 Steve 实例，
跑在 Altare Sandbox，Mineflayer 直连，无协议转换层。

## 功能

- 连服保持在线，掉线/被踢/服务器重启后自动重连（退避 5 秒到 5 分钟）
- 死亡自动重生
- 每 45 秒转视角并挥手防 AFK 踢出，不改变站位
- 记录其他玩家进出和聊天到日志
- Telegram 转发：玩家进出、聊天、被踢时推送（死亡/复活/重连不推）
- 最小视距（tiny），单实例内存约 120-150MB

## 运行

需要 Node.js >= 18，服务器版本需为 Mineflayer 支持的版本（当前 26.1）。

```bash
npm install
MC_HOST=<服务器地址> MC_PORT=<端口> MC_USERNAME=Steve MC_AUTH=offline MC_VERSION=26.1 npm start
```

多实例：复制启动命令，改 MC_HOST/MC_PORT 即可，
每个实例一个 Node 进程。

## 配置（环境变量）

见 .env.example。离线服（online-mode=false）用 MC_AUTH=offline，
名字任意；正版验证服（online-mode=true）用 MC_AUTH=microsoft，
首次运行按终端提示完成微软设备码登录。

服务器有 AuthMe 类登录插件时，用 MC_LOGIN_COMMAND 设置进服后
自动发送的指令，多条用分号分隔，如 `/register 密码 密码;/login 密码`。
含密码时只放环境变量，不提交到仓库。

## 部署到 Linux 沙盒

```bash
./deploy.sh   # 便携安装 Node + npm install，生成 start-bot.sh
./start-bot.sh
```

deploy.sh 只装便携 Node（不装 Java、不装协议转换层），
MC_HOST/MC_PORT/MC_USERNAME/MC_VERSION 可通过环境变量传入。

## Telegram 转发

设置环境变量后启用，token 只放环境变量不进仓库：

```bash
MC_TG_TOKEN=<bot token> MC_TG_CHAT_ID=<chat id> MC_SERVER_LABEL=<服务器标签>
```

多实例部署时每个实例用不同 MC_SERVER_LABEL 区分，
启动脚本命名如 start-mcserverhost.sh / start-fadehost.sh，
日志对应 mcserverhost.log / fadehost.log。
