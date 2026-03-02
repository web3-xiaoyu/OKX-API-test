import { createRouter, createWebHashHistory } from 'vue-router'
import OkxPublicWsTool from '../pages/OkxPublicWsTool.vue'
import HttpTool from '../pages/HttpTool.vue'
import OkxSignedTool from '../pages/OkxSignedTool.vue'
import OkxPrivateWsTool from '../pages/OkxPrivateWsTool.vue'
import OkxBusinessWsTool from '../pages/OkxBusinessWsTool.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/http-public' },
    { path: '/http-public', component: HttpTool },
    { path: '/http-signed', component: OkxSignedTool } ,// 带签名的请求工具页面
    { path: '/ws-public', component: OkxPublicWsTool },
    { path: '/ws-private', component: OkxPrivateWsTool },// OKX私有WebSocket工具页面
    { path: '/ws-business', component: OkxBusinessWsTool } // OKX业务WebSocket工具页面
  ]
})
