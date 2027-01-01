# mc-afk-bot

无 GUI 的 Minecraft 挂机 bot（Java 版），基于
[Mineflayer](https://github.com/PrismarineJS/mineflayer) 直连服务器，
以真实玩家身份占位保活。代码为原创实现，Mineflayer 仅作为依赖库使用，
不是 Mineflayer 官方仓库的 fork。

## 功能

- 连服保持在线，占一个玩家位，服务器看到的就是一个正常玩家
- 掉线、被踢、服务器重启后自动重连（退避 5 秒到 5 分钟）
- 死亡自动重生
- 每 45 秒转视角并挥手，防 AFK 插件踢出，不改变站位
- 记录其他玩家进出和聊天到日志
- Telegram 转发：玩家进出、聊天、被踢时推送，死亡/复活/重连不推
- 最小视距（tiny），单实例内存约 120-150MB

不做：挖矿、走路、打怪、聊天互动。站位不动，出生点请放在安全位置。

## 运行

需要 Node.js >= 18，服务器版本需为 Mineflayer 支持的版本。

```bash
npm install
MC_HOST=<服务器地址> MC_PORT=<端口> MC_USERNAME=Steve MC_AUTH=offline MC_VERSION=26.1 npm start
```

多实例：复制启动命令改 MC_HOST/MC_PORT 即可，每个实例一个 Node 进程。
建议启动脚本与日志按服务器命名，如 start-<服务器>.sh、<服务器>.log。

## 配置（环境变量）

| 变量 | 说明 |
|---|---|
| MC_HOST / MC_PORT | 服务器地址与端口，默认 localhost:25565 |
| MC_USERNAME | bot 玩家名，默认 Steve |
| MC_AUTH | offline（服务器 online-mode=false）或 microsoft（正版验证，首次运行按终端提示完成微软设备码登录） |
| MC_VERSION | 服务器版本，如 26.1；留空自动探测 |
| MC_LOGIN_COMMAND | 进服后自动发送的指令，多条用分号分隔，如 AuthMe 的 /register 与 /login；含密码只放环境变量 |
| MC_ANTI_AFK_SECONDS / MC_ANTI_AFK_MODE | 防 AFK 间隔与模式 look/jump/off |
| MC_TG_TOKEN / MC_TG_CHAT_ID | Telegram 转发，设置后启用；token 只放环境变量，不进仓库 |
| MC_SERVER_LABEL | Telegram 推送的服务器标签，多实例区分用 |

离线服名字任意；正版验证服 bot 占用的就是账号本身，
自己再用同一账号进服会互踢，长期挂机建议用小号或离线服加白名单。

## 部署到 Linux

```bash
./deploy.sh   # 便携安装 Node + npm install，生成 start-bot.sh
./start-bot.sh
```

deploy.sh 只装便携 Node，不装 Java、不装协议转换层，
MC_HOST/MC_PORT/MC_USERNAME/MC_VERSION 可通过环境变量传入。
