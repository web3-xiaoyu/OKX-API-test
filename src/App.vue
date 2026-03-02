<script setup lang="ts">
import { computed, ref, watchEffect, onMounted } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import {
  NLayout,
  NLayoutHeader,
  NLayoutContent,
  NTabs,
  NTab,
  NConfigProvider,
  NSwitch,
  darkTheme,
  NTooltip,
  NButton,
  NSpin,
  useThemeVars,
  NMessageProvider   // 新增导入
} from 'naive-ui'

const themeVars = useThemeVars()

const route = useRoute()
const router = useRouter()

// Tabs 路由映射
const active = computed({
  get: () => {
    if (route.path.startsWith('/ws-business')) return 'ws-business'
    if (route.path.startsWith('/ws-private')) return 'ws-private'
    if (route.path.startsWith('/ws-public')) return 'ws-public'
    if (route.path.startsWith('/http-signed')) return 'http-signed'
    if (route.path.startsWith('/http-public')) return 'http-public'
    return 'http'
  },
  set: (v: string) => {
    if (v === 'ws-public') router.push('/ws-public')
    else if (v === 'ws-private') router.push('/ws-private')
    else if (v === 'ws-business') router.push('/ws-business')
    else if (v === 'http-signed') router.push('/http-signed')
    else router.push('/http-public')
  }
})

// 暗色模式
const THEME_KEY = 'okx-tool-theme'
const themeMode = ref<'light' | 'dark'>(
  (localStorage.getItem(THEME_KEY) as 'light' | 'dark') || 'light'
)

const isDark = computed({
  get: () => themeMode.value === 'dark',
  set: (val: boolean) => {
    themeMode.value = val ? 'dark' : 'light'
  }
})

watchEffect(() => {
  localStorage.setItem(THEME_KEY, themeMode.value)
})

// 网络健康状态
type NetStatus = 'unknown' | 'ok' | 'down'

const checking = ref(false)
const netStatus = ref<NetStatus>('unknown')
const outboundIp = ref<string>('—')
const okxLatencyMs = ref<number | null>(null)
const lastCheckedAt = ref<number | null>(null)
const lastError = ref<string>('')

const statusLabel = computed(() => {
  if (netStatus.value === 'ok') return 'OKX 可达'
  if (netStatus.value === 'down') return 'OKX 不可达'
  return '未检测'
})

const statusDotColor = computed(() => {
  if (netStatus.value === 'ok') return themeVars.value.successColor
  if (netStatus.value === 'down') return themeVars.value.warningColor
  return themeVars.value.textColor3
})

function withTimeout<T>(promise: Promise<T>, ms: number, label = 'timeout'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(label)), ms)
    promise.then((v) => { clearTimeout(t); resolve(v) })
           .catch((e) => { clearTimeout(t); reject(e) })
  })
}

async function fetchText(url: string, ms = 3000): Promise<string> {
  const res = await withTimeout(fetch(url, { cache: 'no-store' }), ms)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.text()).trim()
}

async function fetchJson<T>(url: string, ms = 3000): Promise<T> {
  const res = await withTimeout(fetch(url, { cache: 'no-store' }), ms)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

async function getOutboundIp(): Promise<string> {
  for (const src of [
    () => fetchJson<{ ip: string }>('https://api.ipify.org?format=json', 3000).then(j => j.ip),
    () => fetchText('https://api.ipify.org', 3000),
    () => fetchText('https://icanhazip.com', 3000)
  ]) {
    try { return await src() } catch {}
  }
  return '未知'
}

async function checkOkxLatency(): Promise<{ ok: boolean; latencyMs: number | null; err?: string }> {
  const url = 'https://www.okx.com/api/v5/public/time'
  const start = performance.now()
  try {
    const res = await withTimeout(fetch(url, { cache: 'no-store' }), 3000, 'okx timeout')
    if (!res.ok) throw new Error(`OKX HTTP ${res.status}`)
    return { ok: true, latencyMs: Math.round(performance.now() - start) }
  } catch (e: any) {
    return { ok: false, latencyMs: null, err: String(e?.message || e) }
  }
}

async function runNetworkHealthCheck() {
  if (checking.value) return
  checking.value = true
  lastError.value = ''

  try {
    const [ip, okx] = await Promise.all([getOutboundIp(), checkOkxLatency()])

    outboundIp.value = ip
    okxLatencyMs.value = okx.latencyMs
    lastCheckedAt.value = Date.now()

    if (okx.ok) {
      netStatus.value = 'ok'
    } else {
      netStatus.value = 'down'
      lastError.value = okx.err || 'OKX 不可达'
    }
  } finally {
    checking.value = false
  }
}

onMounted(() => {
  runNetworkHealthCheck()
  // 每2分钟自动检查一次
  setInterval(runNetworkHealthCheck, 2 * 60 * 1000)
})

function handleDocClick(e: MouseEvent) {
  // 阻止 naive-ui 默认的 tab 切换行为
  e.preventDefault()
  e.stopPropagation()

  window.open('https://www.okx.com/docs-v5/zh/', '_blank')
}
</script>

<template>
  <n-config-provider :theme="isDark ? darkTheme : null">
    <n-message-provider placement="top">
      <n-layout style="height: 100vh;">
        <!-- Header -->
        <n-layout-header class="app-header" bordered>
          <div class="header-inner">
            <div class="brand">OKX 接口测试工具</div>

            <n-tabs v-model:value="active" type="line" animated size="medium" class="nav-tabs">
              <n-tab name="http-public">HTTP</n-tab>
              <n-tab name="http-signed">签名 HTTP</n-tab>
              <n-tab name="ws-public">WS(公有)</n-tab>
              <n-tab name="ws-private">WS(私有)</n-tab>
              <n-tab name="ws-business">WS(业务)</n-tab>
              <n-tab name="okx-docs" @click="handleDocClick">接口文档</n-tab>
            </n-tabs>

            <div class="right-tools">
              <n-tooltip trigger="hover" placement="bottom-end">
                <template #trigger>
                  <div class="net-pill">
                    <span class="dot" :style="{ backgroundColor: statusDotColor }"></span>
                    <span class="net-text">{{ statusLabel }}</span>
                    <n-spin v-if="checking" size="small" />
                  </div>
                </template>

                <div style="min-width: 260px; line-height: 1.6;">
                  <div><b>出口 IP：</b>{{ outboundIp }}</div>
                  <div>
                    <b>OKX 时延：</b>
                    <span v-if="okxLatencyMs !== null">{{ okxLatencyMs }} ms</span>
                    <span v-else>—</span>
                  </div>
                  <div>
                    <b>最后检测：</b>
                    <span v-if="lastCheckedAt">{{ new Date(lastCheckedAt).toLocaleTimeString() }}</span>
                    <span v-else>—</span>
                  </div>
                  <div v-if="lastError" style="margin-top: 6px; opacity: 0.8;">
                    <b>错误：</b>{{ lastError }}
                  </div>

                  <div style="margin-top: 10px;">
                    <n-button 
                      size="small" 
                      :loading="checking" 
                      @click="runNetworkHealthCheck"
                      :style="isDark ? {} : { border: '1px solid #ccc', backgroundColor: 'Black', color: 'white' }"
                    >
                      重新检测
                    </n-button>
                  </div>
                </div>
              </n-tooltip>

              <div class="theme-box">
                <span>暗色</span>
                <n-switch v-model:value="isDark" />
              </div>
            </div>
          </div>
        </n-layout-header>

        <!-- 内容 -->
        <n-layout-content style="padding: 24px;">
          <RouterView />
        </n-layout-content>
      </n-layout>
    </n-message-provider>
  </n-config-provider>
</template>

<style scoped>
.app-header {
  padding: 0 28px;
  height: 64px;
  display: flex;
  align-items: center;
}

.header-inner {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.brand {
  font-weight: 700;
  font-size: 16px;
  letter-spacing: 0.5px;
  white-space: nowrap;
}

.nav-tabs {
  flex: 1;
  margin: 0 22px;
  min-width: 0;
}

.right-tools {
  display: flex;
  align-items: center;
  gap: 12px;
  white-space: nowrap;
}

.net-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  cursor: default;
  user-select: none;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
}

.net-text {
  font-size: 12px;
  opacity: 0.9;
}

.theme-box {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
</style>