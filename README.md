# 化学启思

化学学习伙伴：图片诊断、苏格拉底式引导、追问、题库匹配和本地历史记录。

## 构建与运行

需要 Node.js 22 或更新版本及 pnpm 11.13.1。项目保留 Vite + React 和 pnpm 锁文件：

```bash
pnpm install --frozen-lockfile
pnpm run build
```

构建产生 `dist/`（前端静态文件）和 `dist-server/`（独立 Node 后台）。后台不依赖源码树或 node_modules，可以单独复制并通过以下入口启动：

```bash
AI_BASE_URL=https://api.openai.com/v1 \
AI_API_KEY=你的密钥 \
AI_TEXT_MODEL=文本模型名 \
AI_VISION_MODEL=支持图片输入的模型名 \
HOSTNAME=0.0.0.0 PORT=3000 node dist-server/index.mjs
```

后台使用 OpenAI 兼容的 `/chat/completions` 接口。部署者负责配置密钥和模型，浏览器不会接收密钥。`GET /health` 为匿名健康检查；模型未配置时聊天接口返回 503。

将 `dist/` 交给静态服务器，并将 `/api/` 和 `/health` 反向代理至后台。如果部署在子路径（例如 `/chem/`），构建时设置 `VITE_BASE_PATH=/chem/`，后台启动时设置 `BASE_PATH=/chem`，并将 `/chem/api/` 和 `/chem/health` 代理至后台（保留路径）。页面、资源及 API 均使用该基址。

开发时先启动后台，再运行 `pnpm dev`；Vite 将 API 请求代理到 `127.0.0.1:3000`。子路径开发时，前后台也须设置相同的基址。

## 数据

首次打开新版页面时只删除浏览器中旧版模型配置 `chemqi_config_v1` 和 `chemqi_config_v2`。题图、诊断报告和学习对话仍保存在浏览器 IndexedDB 中。诊断图片和对话会经后台发送给部署者配置的模型服务。
