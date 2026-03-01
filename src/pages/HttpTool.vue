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
const method = ref<'GET' | 'POST'>('GET')
const url = ref('https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=SOL-USDT-SWAP')

// 仅 POST 用到（JSON）
const bodyText = ref('{\n  \n}\n')
const sending = ref(false)

// 响应
const respStatus = ref<number | null>(null)
const respTimeMs = ref<number | null>(null)
const respRawText = ref<string>('') // 原始响应文本
const errorText = ref('')

const showPretty = ref(true)

const respPrettyText = computed(() => {
  try {
    const obj = JSON.parse(respRawText.value)
    return JSON.stringify(obj, null, 2)
  } catch {
    return respRawText.value
  }
})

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

async function send() {
  errorText.value = ''
  respStatus.value = null
  respTimeMs.value = null
  respRawText.value = ''

  const u = url.value.trim()
  if (!u) {
    msg.error('请输入 URL')
    return
  }

  let data: any = undefined
  if (method.value === 'POST') {
    const raw = bodyText.value.trim()
    if (raw) {
      try {
        data = JSON.parse(raw)
      } catch {
        msg.error('POST Body 必须是合法 JSON')
        return
      }
    }
  }

  sending.value = true
  const start = performance.now()
  try {
    const res = await axios.request({
      method: method.value,
      url: u,
      data,
      timeout: 20000
    })
    respTimeMs.value = Math.round(performance.now() - start)
    respStatus.value = res.status

    // data 转 string 展示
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
      <n-card title="HTTP 请求" size="small">
        <n-space vertical size="medium">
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
              <n-tag type="info">URL 内可直接写 ?a=1&b=2</n-tag>
            </n-space>

            <n-button type="primary" :loading="sending" @click="send">发送</n-button>
          </n-space>

          <n-input v-model:value="url" placeholder="https://www.okx.com/api/..." />

          <!-- 只有 POST 才显示 Body -->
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
            GET 请求不需要 Body（已隐藏）。如需发送 JSON，请切换到 POST。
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
              <n-button size="small" :disabled="!respRawText" @click="copy(showPretty ? respPrettyText : respRawText)">
                复制
              </n-button>
              <n-select
                :value="showPretty ? 'true' : 'false'"
                @update:value="(val) => showPretty = val === 'true'"
                size="small"
                style="width: 140px;"
                :options="[
                  { label: 'Pretty', value: 'true' },
                  { label: 'Raw', value: 'false' }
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
              <div v-else>{{ showPretty ? respPrettyText : respRawText }}</div>
            </div>
          </n-card>
        </n-space>
      </n-card>
    </n-grid-item>
  </n-grid>
</template>
