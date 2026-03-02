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

// ---------- 基本状态 ----------
const url = ref('wss://ws.okx.com:8443/ws/v5/public')
const status = ref<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'>('DISCONNECTED')
const wsRef = ref<WebSocket | null>(null)

// ---------- 心跳：后台自动 ping ----------
const PING_INTERVAL_SEC = 25
let pingTimer: number | null = null

function startPingLoop() {
  stopPingLoop()
  pingTimer = window.setInterval(() => {
    const ws = wsRef.value
    if (!ws || status.value !== 'CONNECTED') return
    try {
      ws.send('ping')
      // 不想记录 ping 的话，注释掉下一行
      //pushLog('OUT', 'ping')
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

// ---------- 日志 ----------
const logs = ref<LogItem[]>([])
let logId = 1

const paused = ref(false)
const prettyJson = ref(true)

// ---------- 手动发送 ----------
const sendText = ref(
  JSON.stringify(
    { op: 'subscribe', args: [{ channel: 'tickers', instId: 'BTC-USDT' }] },
    null,
    2
  )
)

// ---------- 工具函数 ----------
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

const statusTag = computed(() => {
  if (status.value === 'CONNECTED') return { type: 'success' as const, label: '已连接' }
  if (status.value === 'CONNECTING') return { type: 'warning' as const, label: '连接中' }
  return { type: 'default' as const, label: '未连接' }
})

// ---------- 连接/断开 ----------
function connect() {
  if (status.value !== 'DISCONNECTED') return
  const u = url.value.trim()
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
      // ✅ 后台自动 ping
      startPingLoop()
    }

    ws.onmessage = (ev) => {
      const text = typeof ev.data === 'string' ? ev.data : '[binary message]'
      // ✅ 忽略 pong
      if (text === 'pong') return
      pushLog('IN', text)
    }

    ws.onerror = () => {
      pushLog('ERR', 'ERROR (see browser console for details)')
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

// ---------- 发送 ----------
function sendRaw(text: string) {
  if (status.value !== 'CONNECTED' || !wsRef.value) {
    msg.warning('请先连接 WebSocket')
    return
  }
  wsRef.value.send(text)
  pushLog('OUT', text)
}

function sendManual() {
  const text = sendText.value
  if (!text.trim()) {
    msg.warning('发送内容不能为空')
    return
  }
  sendRaw(text)
}

function copy(text: string) {
  navigator.clipboard.writeText(text)
  msg.success('已复制')
}
// ---------- 清空日志 ----------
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
  <n-grid :cols="12" :x-gap="16" :y-gap="16" style="padding: 16px; max-width: 1300px; margin: 0 auto;">
    <!-- 左侧：配置与发送 -->
    <n-grid-item :span="5">
      <n-card title="WebSocket 配置（Public）" size="small">
        <n-space vertical size="medium">
          <div style="display:flex; gap: 8px; align-items:center; justify-content: space-between;">
            <n-tag :type="statusTag.type">{{ statusTag.label }}</n-tag>
            <n-space>
              <n-button size="small" type="primary" :disabled="status !== 'DISCONNECTED'" @click="connect">
                连接
              </n-button>
              <n-button size="small" type="error" :disabled="status === 'DISCONNECTED'" @click="disconnect">
                断开
              </n-button>
            </n-space>
          </div>

          <n-form label-placement="top">
            <n-form-item label="服务器地址 (ws/wss)">
              <n-input v-model:value="url" placeholder="wss://ws.okx.com:8443/ws/v5/public" />
            </n-form-item>
          </n-form>

          <div style="color:#888; font-size: 12px;">
            已连接后会每 {{ PING_INTERVAL_SEC }} 秒后台发送一次 <b>ping</b>（不显示），收到 <b>pong</b> 会忽略不显示。
          </div>

          <n-divider style="margin: 8px 0;" />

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

    <!-- 右侧：消息记录 -->
    <n-grid-item :span="7">
      <n-card title="消息记录" size="small">
        <n-space justify="space-between" align="center" style="margin-bottom: 8px;">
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
          <div v-if="logs.length === 0" style="color:#999;">暂无消息</div>

          <div v-for="item in logs" :key="item.id" style="margin-bottom: 10px;">
            <span style="color:#666;">
              {{ new Date(item.ts).toLocaleTimeString() }}
            </span>
            <span
              style="margin-left: 8px; font-weight: 700;"
              :style="{
                color:
                  item.dir === 'IN' ? '#0a7' :
                  item.dir === 'OUT' ? '#06c' :
                  item.dir === 'ERR' ? '#c00' : '#555'
              }"
            >
              [{{ item.dir }}]
            </span>
            <div style="margin-top: 4px;">
              {{ item.dir === 'IN' ? (prettyJson ? formatIncoming(item.raw) : item.raw) : item.raw }}
            </div>
          </div>
        </div>
      </n-card>
    </n-grid-item>
  </n-grid>
</template>
