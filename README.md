# 📘 OKX 接口测试工具
> 🌐 [在线使用](https://okx-api-test.web3-xiaoyu.workers.dev/)
 
一个基于 **Vue 3 + Vite + Naive UI** 构建的 OKX 接口调试工具，支持：

- ✅ 公有 WebSocket 调试
- ✅ 私有 WebSocket 登录与订阅调试
- ✅ Business WebSocket 调试（支持手动登录）
- ✅ 普通 HTTP 请求调试
- ✅ OKX 签名 HTTP 请求调试
- ✅ JSON 美化 / 原始查看
- ✅ 自动心跳机制（后台 ping）
- ✅ 暗色 / 亮色模式切换

本工具主要用于本地开发调试 OKX API。

------

## 🛠 技术栈

- Vue 3 (Composition API + `<script setup>`)
- Vite
- Naive UI
- Vue Router
- Axios
- Web Crypto API (HMAC-SHA256 签名)

------

## ✨ 功能模块

### 1️⃣ HTTP 调试

- 支持 GET / POST
- 自由输入 URL
- 支持 JSON Body
- JSON 自动格式化
- 响应状态码与耗时显示

------

### 2️⃣ OKX 签名 HTTP

- 填写：

  - apiKey
  - secretKey
  - passphrase

- 自动构造签名：

  ```
  timestamp + method + requestPath + body
  ```

- 使用 HMAC-SHA256 + Base64 编码

- 适用于 OKX 私有 REST API 调试

------

### 3️⃣ WS(公有)

连接：

```
wss://ws.okx.com:8443/ws/v5/public
```

特点：

- 连接成功后自动后台每 25 秒发送 `ping`
- 自动忽略 `pong`
- 支持手动发送 subscribe / unsubscribe
- JSON 美化开关
- 支持暂停显示

------

### 4️⃣ WS(私有)

连接：

```
wss://ws.okx.com:8443/ws/v5/private
```

特点：

- 连接成功后自动发送 login
- 自动后台 ping
- 忽略 pong
- 支持手动发送订阅
- 支持 JSON 美化

登录签名规则：

```
timestamp + "GET" + "/users/self/verify"
```

------

### 5️⃣ WS(业务)

连接：

```
wss://ws.okx.com:8443/ws/v5/business
```

特点：

- 连接成功后自动后台 ping
- 不自动登录
- 提供“手动发送登录”按钮
- 适用于部分需要登录 / 不需要登录的业务频道

------

## 🎨 主题模式

支持：

- 🌞 亮色模式
- 🌙 暗色模式

使用 Naive UI `darkTheme` 实现，并自动保存至 localStorage。

------

## ⚠️ 安全提示

本项目中：

- `secretKey` 在前端参与签名
- 所有 API Key 均在浏览器环境运行

⚠️ 请仅用于本地调试
 ⚠️ 不建议部署到公网

如用于生产环境，建议使用后端签名。

------

## 🚀 本地运行

### 安装依赖

```bash
pnpm install
```

### 启动开发环境

```bash
pnpm dev
```

默认地址：

```
http://localhost:5173
```

### 构建生产版本

```bash
pnpm build
```

------

## 📂 项目结构

```
src/
 ├─ pages/
 │   ├─ HttpTool.vue
 │   ├─ OkxSignedTool.vue
 │   ├─ OkxPublicWsTool.vue
 │   ├─ OkxPrivateWsTool.vue
 │   └─ OkxBusinessWsTool.vue
 ├─ router/
 ├─ App.vue
 └─ main.ts
```

------



