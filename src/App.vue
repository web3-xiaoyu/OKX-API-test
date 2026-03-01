<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import {
  NLayout,
  NLayoutHeader,
  NLayoutContent,
  NTabs,
  NTab,
  NMessageProvider,
  NConfigProvider,
  NSwitch,
  darkTheme
} from 'naive-ui'

const route = useRoute()
const router = useRouter()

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
</script>

<template>
  <n-config-provider :theme="isDark ? darkTheme : null">
    <n-layout style="height: 100vh;">
      
      <!-- Header -->
      <n-layout-header class="app-header" bordered>
        <div class="header-inner">
          
          <!-- 左侧品牌 -->
          <div class="brand">
            OKX 接口测试工具
          </div>

          <!-- 中间导航 -->
          <n-tabs
            v-model:value="active"
            type="line"
            animated
            size="medium"
            class="nav-tabs"
          >
            <n-tab name="http-public">HTTP</n-tab>
            <n-tab name="http-signed">签名 HTTP</n-tab>
            <n-tab name="ws-public">WS(公有)</n-tab>
            <n-tab name="ws-private">WS(私有)</n-tab>
            <n-tab name="ws-business">WS(业务)</n-tab>
          </n-tabs>

          <!-- 右侧暗色 -->
          <div class="theme-box">
            <span>暗色</span>
            <n-switch v-model:value="isDark" />
          </div>

        </div>
      </n-layout-header>

      <!-- 内容 -->
      <n-layout-content style="padding: 24px;">
        <n-message-provider>
          <RouterView />
        </n-message-provider>
      </n-layout-content>

    </n-layout>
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
}

.brand {
  font-weight: 700;
  font-size: 16px;
  letter-spacing: 0.5px;
  white-space: nowrap;
}

.nav-tabs {
  flex: 1;
  margin: 0 40px;
}

.theme-box {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
</style>
