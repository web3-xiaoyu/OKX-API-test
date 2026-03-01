<script setup lang="ts">
import { useThemeVars } from 'naive-ui'
import { computed, ref } from 'vue'
import axios from 'axios'
import {
  NButton,
  NCard,
  NGrid,
  NGridItem,
  NInput,
  NSelect,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui'

const msg = useMessage()
const themeVars = useThemeVars()

// ---------- 认证信息 ----------
const apiKey = ref('')
const secretKey = ref('')
const passphrase = ref('')

// ---------- 请求 ----------
const method = ref<'GET' | 'POST'>('GET')
const url = ref('https://www.okx.com/api/v5/account/balance') // 私有接口示例
const bodyText = ref('{\n  \n}\n') // POST JSON

const sending = ref(false)

// ---------- 响应 ----------
const respStatus = ref<number | null>(null)
const respTimeMs = ref<number | null>(null)
const respRawText = ref<string>('')
const errorText = ref('')
const showPretty = ref('pretty')

const respPrettyText = computed(() => {
  try {
    const obj = JSON.parse(respRawText.value)
    return JSON.stringify(obj, null, 2)
  } catch {
    return respRawText.value
  }
})

// ---------- 工具 ----------
function copy(text: string) {
  navigator.clipboard.writeText(text)
  msg.success('已复制')
}

function formatBodyJson() {
  const raw = bodyText.value
  if (!raw.trim()) return
  try {
    const obj = JSON.parse(raw)
    bodyText.value = JSON.stringify(obj, null, 2)
    msg.success('Body JSON 已格式化')
  } catch {
    msg.error('Body 不是合法 JSON')
  }
}

function mustFilledCreds(): boolean {
  if (!apiKey.value.trim()) return msg.error('请输入 apiKey'), true
  if (!secretKey.value.trim()) return msg.error('请输入 secretKey'), true
  if (!passphrase.value.trim()) return msg.error('请输入 passphrase'), true
  return false
}

function parseRequestPath(fullUrl: string): { origin: string; requestPath: string } {
  const u = new URL(fullUrl)
  return { origin: u.origin, requestPath: u.pathname + u.search }
}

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
 * OKX 签名：timestamp + method + requestPath + body（GET/DELETE body 为空字符串）
 * timestamp 用 ISO 8601 UTC（Date.toISOString）
 */
async function buildOkxHeaders(methodUpper: string, requestPath: string, body: string) {
  const timestamp = new Date().toISOString() // e.g. 2020-12-08T09:08:57.715Z :contentReference[oaicite:3]{index=3}
  const prehash = timestamp + methodUpper + requestPath + body // :contentReference[oaicite:4]{index=4}
  const sign = await hmacSha256Base64(secretKey.value, prehash)

  return {
    'OK-ACCESS-KEY': apiKey.value,
    'OK-ACCESS-SIGN': sign,
    'OK-ACCESS-TIMESTAMP': timestamp,
    'OK-ACCESS-PASSPHRASE': passphrase.value,
    'Content-Type': 'application/json'
  }
}

async function send() {
  errorText.value = ''
  respStatus.value = null
  respTimeMs.value = null
  respRawText.value = ''

  if (mustFilledCreds()) return

  const fullUrl = url.value.trim()
  if (!fullUrl) {
    msg.error('请输入 URL')
    return
  }

  let requestPath = ''
  try {
    const parsed = parseRequestPath(fullUrl)
    requestPath = parsed.requestPath // path + query 必须参与签名 :contentReference[oaicite:5]{index=5}
  } catch {
    msg.error('URL 不合法')
    return
  }

  const methodUpper = method.value.toUpperCase()

  // body 规则：GET/DELETE 为空字符串；POST 用原始 JSON 字符串
  let bodyForSign = ''
  let data: any = undefined

  if (methodUpper === 'POST') {
    const raw = bodyText.value.trim()
    if (raw) {
      try {
        // OKX 以 body 字符串参与签名；我们也用同一份 JSON 字符串作为请求体
        JSON.parse(raw) // 只做合法性校验
        bodyForSign = raw
        data = raw // 让 axios 原样发送字符串（更贴近你 Java 版本）
      } catch {
        msg.error('POST Body 必须是合法 JSON')
        return
      }
    } else {
      bodyForSign = ''
      data = ''
    }
  }

  sending.value = true
  const start = performance.now()
  try {
    const headers = await buildOkxHeaders(methodUpper, requestPath, bodyForSign)

    const res = await axios.request({
      method: methodUpper as any,
      url: fullUrl,
      data, // POST 时发送字符串 JSON
      headers,
      timeout: 20000
    })

    respTimeMs.value = Math.round(performance.now() - start)
    respStatus.value = res.status

    if (typeof res.data === 'string') respRawText.value = res.data
    else respRawText.value = JSON.stringify(res.data)
  } catch (e: any) {
    respTimeMs.value = Math.round(performance.now() - start)
    respStatus.value = e?.response?.status ?? null

    const data = e?.response?.data
    if (typeof data === 'string') respRawText.value = data
    else if (data != null) respRawText.value = JSON.stringify(data)

    errorText.value = e?.message ? String(e.message) : '请求失败'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <n-grid :cols="12" :x-gap="16" :y-gap="16" style="max-width: 1400px; margin: 0 auto;">
    <!-- 请求区 -->
    <n-grid-item :span="6">
      <n-card title="OKX（签名）请求" size="small">
        <n-space vertical size="medium">
          <n-tag type="warning">
            提醒：secretKey 放在前端有泄露风险，建议只本地自用，不要部署到公网。
          </n-tag>

          <n-card title="认证信息" size="small" embedded>
            <n-space vertical size="small">
              <n-input v-model:value="apiKey" placeholder="apiKey（OK-ACCESS-KEY）" />
              <n-input v-model:value="secretKey" type="password" show-password-on="click" placeholder="secretKey（用于签名）" />
              <n-input v-model:value="passphrase" type="password" show-password-on="click" placeholder="passphrase（OK-ACCESS-PASSPHRASE）" />
            </n-space>
          </n-card>

          <n-space align="center" justify="space-between">
            <n-space align="center">
              <n-select
                v-model:value="method"
                :options="[
                  { label: 'GET', value: 'GET' },
                  { label: 'POST', value: 'POST' }
                ]"
                size="small"
                style="width: 110px;"
              />
              <n-tag type="info">URL 可直接带 query</n-tag>
            </n-space>

            <n-button type="primary" :loading="sending" @click="send">发送</n-button>
          </n-space>

          <n-input v-model:value="url" placeholder="https://www.okx.com/api/v5/..." />

          <n-card v-if="method === 'POST'" title="Body（JSON）" size="small" embedded>
            <n-space vertical size="small">
              <n-input
                v-model:value="bodyText"
                type="textarea"
                :autosize="{ minRows: 10, maxRows: 18 }"
                placeholder="请输入 JSON body"
              />
              <n-space>
                <n-button size="small" @click="formatBodyJson">格式化 JSON</n-button>
                <n-button size="small" @click="copy(bodyText)">复制</n-button>
              </n-space>
            </n-space>
          </n-card>

          <div v-else style="color:#888; font-size: 12px;">
            GET 请求 body 为空字符串参与签名（并且不发送 body）。
          </div>
        </n-space>
      </n-card>
    </n-grid-item>

    <!-- 响应区 -->
    <n-grid-item :span="6">
      <n-card title="响应" size="small">
        <n-space vertical size="medium">
          <n-space align="center" justify="space-between">
            <n-space align="center">
              <n-tag v-if="respStatus !== null" :type="respStatus >= 200 && respStatus < 300 ? 'success' : 'error'">
                Status: {{ respStatus }}
              </n-tag>
              <n-tag v-if="respTimeMs !== null" type="info">Time: {{ respTimeMs }} ms</n-tag>
              <n-tag v-if="errorText" type="warning">Error: {{ errorText }}</n-tag>
            </n-space>

            <n-space align="center">
              <n-button size="small" :disabled="!respRawText" @click="copy(showPretty === 'pretty' ? respPrettyText : respRawText)">
                复制
              </n-button>
              <n-select
                v-model:value="showPretty"
                size="small"
                style="width: 140px;"
                :options="[
                  { label: 'Pretty', value: 'pretty' },
                  { label: 'Raw', value: 'raw' }
                ]"
              />
            </n-space>
          </n-space>

          <n-card title="Response Body" size="small" embedded>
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
              <div v-if="!respRawText" style="color:#999;">暂无响应</div>
              <div v-else>{{ showPretty === 'pretty' ? respPrettyText : respRawText }}</div>
            </div>
          </n-card>
        </n-space>
      </n-card>
    </n-grid-item>
  </n-grid>
</template>
