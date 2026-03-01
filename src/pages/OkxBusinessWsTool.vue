<script setup lang="ts">
import { useThemeVars } from 'naive-ui'
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  NButton,
  NCard,
  NCheckbox,
  NDivider,
  NForm,
  NFormItem,
  NGrid,
  NGridItem,
  NInput,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui'

type LogDir = 'IN' | 'OUT' | 'SYS' | 'ERR'
type LogItem = { id: number; ts: number; dir: LogDir; raw: string }

const msg = useMessage()
const themeVars = useThemeVars()

// ===== 配置 =====
const wsUrl = ref('wss://ws.okx.com:8443/ws/v5/business')

// 认证（可选：因为你要手动登录，有的订阅不需要登录）
const apiKey = ref('')
const secretKey = ref('')
const passphrase = ref('')

// ===== WS 状态 =====
const status = ref<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'>('DISCONNECTED')
const wsRef = ref<WebSocket | null>(null)

// ===== 心跳：后台自动 ping（不打印 ping / 忽略 pong）=====
const PING_INTERVAL_SEC = 25
let pingTimer: number | null = null

function startPingLoop() {
  stopPingLoop()
  pingTimer = window.setInterval(() => {
    const ws = wsRef.value
    if (!ws || status.value !== 'CONNECTED') return
    try {
      ws.send('ping') // ✅ 不记录到日志
    } catch (e: any) {
      pushLog('ERR', `PING FAILED: ${String(e?.message || e)}`)
    }
  }, PING_INTERVAL_SEC * 1000)
  pushLog('SYS', `PING LOOP START interval=${PING_INTERVAL_SEC}s`)
}

function stopPingLoop() {
  if (pingTimer !== null) {
    clearInterval(pingTimer)
    pingTimer = null
    pushLog('SYS', 'PING LOOP STOP')
  }
}

// ===== 日志 =====
const logs = ref<LogItem[]>([])
let logId = 1
const paused = ref(false)
const prettyJson = ref(true)

// ===== 手动发送 =====
const sendText = ref(`{
    "op": "subscribe",
    "args": [{
        "channel": "candle15m",
        "instId": "BTC-USDT-SWAP"
    }]
}`)

// ===== UI =====
const statusTag = computed(() => {
  if (status.value === 'CONNECTED') return { type: 'success' as const, label: '已连接' }
  if (status.value === 'CONNECTING') return { type: 'warning' as const, label: '连接中' }
  return { type: 'default' as const, label: '未连接' }
})

function pushLog(dir: LogDir, text: string) {
  if (paused.value && dir === 'IN') return
  logs.value.unshift({ id: logId++, ts: Date.now(), dir, raw: text })
}

function formatIncoming(text: string): string {
  if (!prettyJson.value) return text
  try {
    const obj = JSON.parse(text)
    return JSON.stringify(obj, null, 2)
  } catch {
    return text
  }
}

function copy(text: string) {
  navigator.clipboard.writeText(text)
  msg.success('已复制')
}

// ===== HMAC-SHA256(Base64) =====
function toBase64(bytes: ArrayBuffer): string {
  const bin = String.fromCharCode(...new Uint8Array(bytes))
  return btoa(bin)
}

async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return toBase64(sig)
}

/**
 * OKX WS 登录 payload（通常 business/private 一样）
 * prehash = timestamp + "GET" + "/users/self/verify" + ""
 */
async function buildLoginMessage() {
  const timestamp = String(Math.floor(Date.now() / 1000)) // epoch second
  const prehash = timestamp + 'GET' + '/users/self/verify' + ''
  const sign = await hmacSha256Base64(secretKey.value, prehash)

  return JSON.stringify({
    op: 'login',
    args: [
      {
        apiKey: apiKey.value,
        passphrase: passphrase.value,
        timestamp,
        sign
      }
    ]
  })
}

function credsFilled(): boolean {
  if (!apiKey.value.trim()) return msg.error('请输入 apiKey'), false
  if (!secretKey.value.trim()) return msg.error('请输入 secretKey'), false
  if (!passphrase.value.trim()) return msg.error('请输入 passphrase'), false
  return true
}

// ===== connect / disconnect =====
function connect() {
  if (status.value !== 'DISCONNECTED') return

  const u = wsUrl.value.trim()
  if (!u) {
    msg.error('请输入 WebSocket 地址')
    return
  }

  status.value = 'CONNECTING'
  pushLog('SYS', `CONNECT -> ${u}`)

  try {
    const ws = new WebSocket(u)
    wsRef.value = ws

    ws.onopen = () => {
      status.value = 'CONNECTED'
      pushLog('SYS', 'OPEN')
      msg.success('连接成功')

      // ✅ business：不自动 login，只启动心跳
      startPingLoop()
    }

    ws.onmessage = (ev) => {
      const text = typeof ev.data === 'string' ? ev.data : '[binary message]'
      if (text === 'pong') return // ✅ 忽略 pong
      pushLog('IN', text)
    }

    ws.onerror = () => {
      pushLog('ERR', 'ERROR (see browser console)')
    }

    ws.onclose = (ev) => {
      pushLog('SYS', `CLOSE code=${ev.code} reason=${ev.reason || '(no reason)'}`)
      status.value = 'DISCONNECTED'
      wsRef.value = null
      stopPingLoop()
    }
  } catch (e: any) {
    status.value = 'DISCONNECTED'
    wsRef.value = null
    pushLog('ERR', `CONNECT FAILED: ${String(e?.message || e)}`)
    msg.error('连接失败')
  }
}

function disconnect() {
  stopPingLoop()
  if (wsRef.value) {
    pushLog('SYS', 'CLOSE (client)')
    wsRef.value.close()
    wsRef.value = null
  }
  status.value = 'DISCONNECTED'
}

// ===== 手动发送 =====
function sendManual() {
  const ws = wsRef.value
  if (!ws || status.value !== 'CONNECTED') {
    msg.warning('请先连接 WebSocket')
    return
  }
  const text = sendText.value
  if (!text.trim()) {
    msg.warning('发送内容不能为空')
    return
  }
  ws.send(text)
  pushLog('OUT', text)
}

// ===== 手动登录 =====
async function sendLogin() {
  const ws = wsRef.value
  if (!ws || status.value !== 'CONNECTED') {
    msg.warning('请先连接 WebSocket')
    return
  }
  if (!credsFilled()) return

  try {
    const loginMsg = await buildLoginMessage()
    ws.send(loginMsg)
    pushLog('OUT', loginMsg)
    pushLog('SYS', 'LOGIN SENT (manual)')
  } catch (e: any) {
    pushLog('ERR', `LOGIN BUILD/SEND FAILED: ${String(e?.message || e)}`)
  }
}

// ===== 清空 =====
function clearLogs() {
  logs.value = []
  logId = 1
  pushLog('SYS', 'LOG CLEARED')
}

onBeforeUnmount(() => {
  stopPingLoop()
  wsRef.value?.close()
})
</script>

<template>
  <n-grid :cols="12" :x-gap="16" :y-gap="16" style="padding:16px; max-width:1300px; margin:0 auto;">
    <!-- 左侧 -->
    <n-grid-item :span="5">
      <n-card title="OKX Business WS（手动登录）" size="small">
        <n-space vertical size="medium">
          <n-tag type="info">
            连接成功后自动后台 ping；是否登录由你手动控制（有些业务不登录也能订阅）
          </n-tag>

          <div style="display:flex; justify-content:space-between; align-items:center;">
            <n-tag :type="statusTag.type">{{ statusTag.label }}</n-tag>
            <n-space>
              <n-button size="small" type="primary" :disabled="status !== 'DISCONNECTED'" @click="connect">连接</n-button>
              <n-button size="small" type="error" :disabled="status === 'DISCONNECTED'" @click="disconnect">断开</n-button>
            </n-space>
          </div>

          <n-form label-placement="top">
            <n-form-item label="WS 地址">
              <n-input v-model:value="wsUrl" />
            </n-form-item>

            <n-divider style="margin: 8px 0;" />

            <n-form-item label="apiKey（可选，手动登录才需要）">
              <n-input v-model:value="apiKey" />
            </n-form-item>

            <n-form-item label="secretKey（可选，手动登录才需要）">
              <n-input v-model:value="secretKey" type="password" show-password-on="click" />
            </n-form-item>

            <n-form-item label="passphrase（可选，手动登录才需要）">
              <n-input v-model:value="passphrase" type="password" show-password-on="click" />
            </n-form-item>

            <n-space>
              <n-button size="small" type="warning" :disabled="status !== 'CONNECTED'" @click="sendLogin">
                发送登录(Login)
              </n-button>
            </n-space>
          </n-form>

          <div style="color:#888; font-size:12px;">
            已连接后会每 {{ PING_INTERVAL_SEC }} 秒后台发送一次 <b>ping</b>（不显示），收到 <b>pong</b> 会忽略不显示。
          </div>

          <n-divider />

          <n-card title="手动发送" size="small" embedded>
            <n-space vertical size="small">
              <n-input v-model:value="sendText" type="textarea" :autosize="{ minRows: 8, maxRows: 16 }" />
              <n-space>
                <n-button type="primary" size="small" :disabled="status !== 'CONNECTED'" @click="sendManual">发送</n-button>
                <n-button size="small" @click="copy(sendText)">复制</n-button>
              </n-space>
            </n-space>
          </n-card>
        </n-space>
      </n-card>
    </n-grid-item>

    <!-- 右侧 -->
    <n-grid-item :span="7">
      <n-card title="消息记录" size="small">
        <n-space justify="space-between" align="center" style="margin-bottom:8px;">
          <n-space align="center">
            <n-checkbox v-model:checked="paused">暂停接收(仅暂停显示)</n-checkbox>
            <n-checkbox v-model:checked="prettyJson">JSON 美化</n-checkbox>
          </n-space>
          <n-space>
            <n-button size="small" @click="clearLogs">清空</n-button>
          </n-space>
        </n-space>

        <div
          :style="{
                height: '72vh',
                overflow: 'auto',
                borderRadius: '8px',
                padding: '10px',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '12px',
                lineHeight: '1.4',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                backgroundColor: themeVars.cardColor,
                border: '1px solid ' + themeVars.dividerColor
                }"
        >
          <div v-if="logs.length===0" style="color:#999;">暂无消息</div>

          <div v-for="item in logs" :key="item.id" style="margin-bottom:10px;">
            <span style="color:#666;">{{ new Date(item.ts).toLocaleTimeString() }}</span>
            <span
              style="margin-left:8px; font-weight:700;"
              :style="{ color: item.dir==='IN' ? '#0a7' : item.dir==='OUT' ? '#06c' : item.dir==='ERR' ? '#c00' : '#555' }"
            >
              [{{ item.dir }}]
            </span>
            <div style="margin-top:4px;">
              {{ item.dir === 'IN' ? (prettyJson ? formatIncoming(item.raw) : item.raw) : item.raw }}
            </div>
          </div>
        </div>
      </n-card>
    </n-grid-item>
  </n-grid>
</template>
