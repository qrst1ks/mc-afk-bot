#!/usr/bin/env node
'use strict'

/**
 * 无 GUI Minecraft 挂机 bot（Java 版）
 *
 * 作用只有一个：以一个真实玩家的身份连进服务器并一直在线。
 * 不挖矿、不走路、不打怪。掉线自动重连，死亡自动重生，
 * 每隔一段时间转一下视角（可选原地跳一下）防 AFK 踢出。
 *
 * 配置全部走环境变量，见 .env.example / README.md。
 * 账号凭据不写进代码：离线模式只需要一个名字；
 * 正版模式首次运行会打印微软设备码登录提示，令牌由库自行缓存。
 */

const mineflayer = require('mineflayer')

const config = {
  host: process.env.MC_HOST || 'localhost',
  port: Number(process.env.MC_PORT || 25565),
  username: process.env.MC_USERNAME || 'Steve',
  // offline = 服务器 online-mode=false；microsoft = 正版验证服务器
  auth: process.env.MC_AUTH || 'offline',
  // 留空 = 自动探测服务器版本
  version: process.env.MC_VERSION || false,
  // 可选：进服后自动发送的一条指令，如离线服的 /login 密码。
  // 只从环境变量读，不落盘、不打日志。
  loginCommand: process.env.MC_LOGIN_COMMAND || '',
  antiAfkSeconds: Number(process.env.MC_ANTI_AFK_SECONDS || 45),
  // look = 只转视角+挥手；jump = 再加原地跳；off = 完全不动
  antiAfkMode: process.env.MC_ANTI_AFK_MODE || 'look',
  logChat: process.env.MC_LOG_CHAT === '1',
  tgToken: process.env.MC_TG_TOKEN || '',
  tgChatId: process.env.MC_TG_CHAT_ID || '',
  serverLabel: process.env.MC_SERVER_LABEL || '',
}

if (!['offline', 'microsoft'].includes(config.auth)) {
  console.error(`MC_AUTH 只能是 offline 或 microsoft，收到的是：${config.auth}`)
  process.exit(1)
}
if (!['look', 'jump', 'off'].includes(config.antiAfkMode)) {
  console.error(`MC_ANTI_AFK_MODE 只能是 look、jump 或 off，收到的是：${config.antiAfkMode}`)
  process.exit(1)
}

function log(message) {
  console.log(`[${new Date().toISOString()}] ${message}`)
}

// Telegram 推送：玩家进出、聊天、被踢时通知。token 只从环境变量读。
async function tgNotify(text) {
  if (!config.tgToken || !config.tgChatId) return
  const label = config.serverLabel ? `[${config.serverLabel}] ` : ''
  try {
    const res = await fetch(`https://api.telegram.org/bot${config.tgToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: config.tgChatId, text: label + text }),
    })
    if (!res.ok) log(`TG 推送失败：HTTP ${res.status}`)
  } catch (err) {
    log(`TG 推送失败：${err && err.message ? err.message : err}`)
  }
}

// 被踢原因可能是 NBT 结构（如服务器关闭的 translate key），转成人话再推 TG。
function kickReasonText(reason) {
  const key = (reason && reason.value && reason.value.translate && reason.value.translate.value) || (reason && reason.translate)
  if (key === 'multiplayer.disconnect.server_shutdown') return '服务器关闭'
  if (key) return key
  const text = (reason && reason.value && reason.value.text && reason.value.text.value) || (reason && reason.text)
  if (text) return text
  return typeof reason === 'string' ? reason : JSON.stringify(reason)
}

let bot = null
let antiAfkTimer = null
let reconnectTimer = null
let reconnectDelayMs = 5000
let stopping = false
// Steve 是否已进服在线；掉线推送只在「在线 -> 断开」时发一次，
// 重连失败不重复推，重新进服时推一条恢复通知与掉线成对。
let wasOnline = false
let outagePending = false

function stopAntiAfk() {
  if (antiAfkTimer) {
    clearInterval(antiAfkTimer)
    antiAfkTimer = null
  }
}

function startAntiAfk() {
  stopAntiAfk()
  if (config.antiAfkMode === 'off' || config.antiAfkSeconds <= 0) return

  antiAfkTimer = setInterval(() => {
    if (!bot || !bot.entity) return
    // 随机转视角 + 挥手：足以让大多数 AFK 检测认为玩家还在，
    // 又不会改变站位，不会走下悬崖或走进岩浆。
    const yaw = Math.random() * Math.PI * 2
    const pitch = (Math.random() - 0.5) * 0.6
    bot.look(yaw, pitch, true).catch(() => {})
    try {
      bot.swingArm()
    } catch (_) {
      // 挥手失败不影响在线，忽略
    }
    if (config.antiAfkMode === 'jump') {
      bot.setControlState('jump', true)
      setTimeout(() => {
        if (bot) bot.setControlState('jump', false)
      }, 300)
    }
  }, config.antiAfkSeconds * 1000)
}

function scheduleReconnect(reason) {
  if (stopping || reconnectTimer) return
  const jitter = Math.floor(Math.random() * 2000)
  const waitMs = reconnectDelayMs + jitter
  log(`连接结束（${reason}），${Math.round(waitMs / 1000)} 秒后重连`)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connect()
  }, waitMs)
  // 退避：5s -> 10s -> 20s -> ... 上限 5 分钟，避免服务器重启时刷屏重连
  reconnectDelayMs = Math.min(reconnectDelayMs * 2, 5 * 60 * 1000)
}

function connect() {
  if (stopping) return
  log(`正在连接 ${config.host}:${config.port}，用户名 ${config.username}，验证模式 ${config.auth}`)

  bot = mineflayer.createBot({
    host: config.host,
    port: config.port,
    username: config.username,
    auth: config.auth,
    version: config.version,
    // 只要在线，不要视野：最小视距大幅减少区块加载和内存占用
    viewDistance: 'tiny',
  })

  let loginCommandSent = false

  bot.once('spawn', () => {
    reconnectDelayMs = 5000
    wasOnline = true
    if (outagePending) {
      outagePending = false
      tgNotify('Steve 已重连进服')
    }
    const pos = bot.entity ? bot.entity.position : null
    const where = pos
      ? `位置 ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`
      : '位置未知'
    log(`已进服并在线。${where}，血量 ${bot.health}，饥饿 ${bot.food}`)

    if (config.loginCommand && !loginCommandSent) {
      loginCommandSent = true
      const cmds = config.loginCommand.split(';').map((c) => c.trim()).filter(Boolean)
      cmds.forEach((cmd, i) => {
        setTimeout(() => {
          if (bot) bot.chat(cmd)
          log(`已发送进服登录指令 ${i + 1}/${cmds.length}（内容不打日志）`)
        }, 1500 + i * 2500)
      })
    }

    startAntiAfk()
  })

  bot.on('playerJoined', (player) => {
    if (player.username !== config.username) { log(`玩家进服：${player.username}`); tgNotify(`玩家进服：${player.username}`) }
  })
  bot.on('playerLeft', (player) => {
    if (player.username !== config.username) { log(`玩家离开：${player.username}`); tgNotify(`玩家离开：${player.username}`) }
  })
  bot.on('chat', (username, message) => {
    if (username !== config.username) { log(`聊天 <${username}> ${message}`); tgNotify(`聊天 <${username}> ${message}`) }
  })
  bot.on('death', () => {
    log('bot 死亡，等待自动重生')
    // mineflayer 默认自动重生；这里兜底手动触发一次
    setTimeout(() => {
      if (bot) {
        try {
          bot.respawn()
        } catch (_) {}
      }
    }, 1000)
  })

  bot.on('kicked', (reason) => {
    const text = kickReasonText(reason)
    log(`被服务器踢出：${text}`)
    wasOnline = false
    outagePending = true
    tgNotify(`Steve 被踢出：${text}`)
  })

  bot.on('error', (err) => {
    log(`连接错误：${err && err.message ? err.message : err}`)
  })

  if (config.logChat) {
    bot.on('chat', (username, message) => {
      log(`<${username}> ${message}`)
    })
  }

  bot.once('end', (reason) => {
    if (wasOnline) {
      wasOnline = false
      outagePending = true
      tgNotify('Steve 掉线，服务器可能停了，正在重连')
    }
    stopAntiAfk()
    bot = null
    scheduleReconnect(reason || 'end')
  })
}

function shutdown(signal) {
  if (stopping) return
  stopping = true
  log(`收到 ${signal}，正在下线`)
  stopAntiAfk()
  if (reconnectTimer) clearTimeout(reconnectTimer)
  if (bot) {
    try {
      bot.quit('挂机 bot 停止')
    } catch (_) {}
  }
  // 给 quit 包一点发出去的时间，然后退出
  setTimeout(() => process.exit(0), 500)
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

connect()
