# 化学启思 · 独立思考的化学学习伙伴

拍照诊断错因，结合教材章节进行苏格拉底式引导学习，先思考再看解析，并支持继续追问和真题练习。

## 构建和启动

需要 Node.js 20.19+（或 22.12+）和 pnpm。正式部署使用同一个 Node 服务提供页面和模型接口：

```bash
pnpm install --frozen-lockfile
pnpm run build
HOSTNAME=0.0.0.0 PORT=3000 API_KEY=你的密钥 TEXT_MODEL=文本模型 VISION_MODEL=视觉模型 node dist/server/index.mjs
```

访问 `http://localhost:3000/`。只读健康检查为 `GET /api/health`，无需登录，服务启动后返回 200；它不检查模型配置或模型服务是否可用。

构建结果为 `dist/public/`（页面及公开资源）和 `dist/server/`（Node 入口 `index.mjs`）。后台只使用 Node 内置模块，无额外运行依赖。发布时将两个目录保持为相邻的 `public/` 和 `server/`，从任意工作目录运行 `node server/index.mjs` 即可，无需源码或构建依赖。

### 模型配置

后台调用 OpenAI 兼容的 `chat/completions` 接口：

- `API_KEY`：文本和视觉模型共用的密钥；也可分别设置 `TEXT_API_KEY`、`VISION_API_KEY`，各自优先。
- `TEXT_MODEL`、`VISION_MODEL`：分别用于学习对话、题库匹配和图片诊断的模型名称；视觉模型需支持图片输入。
- `API_BASE_URL`：共用的接口基础地址，默认 `https://api.openai.com/v1`；可分别用 `TEXT_BASE_URL`、`VISION_BASE_URL` 覆盖。
- `HOSTNAME`、`PORT`：监听地址和端口，默认 `0.0.0.0`、`3000`。

配置仅在后台读取，不要以 `VITE_` 前缀提供密钥。缺少模型配置不影响健康检查，但相应模型请求会返回错误。后台不保存请求内容；题图和对话会为生成结果发送给配置的模型服务商。

### 部署到子路径

构建和运行时使用相同的 `BASE_PATH`（例如 `/chem`）：

```bash
BASE_PATH=/chem pnpm run build
BASE_PATH=/chem HOSTNAME=0.0.0.0 PORT=3000 API_KEY=你的密钥 TEXT_MODEL=文本模型 VISION_MODEL=视觉模型 node dist/server/index.mjs
```

首页为 `/chem/`，健康检查为 `/chem/api/health`。反向代理需保留该路径前缀。

## 数据与开发

诊断报告、题图及学习对话保存在浏览器原有的 `chem-qisi` IndexedDB 中；更新不会清除历史。旧版浏览器保存的 `chemqi_config_v1` 和 `chemqi_config_v2` 配置会在启动时删除。IndexedDB 按浏览器来源隔离，换域名或端口不会自动迁移历史。

开发时先按上述方式构建并启动后台，再执行 `pnpm dev` 启动 Vite；Vite 将 API 请求代理到 `127.0.0.1:3000`。使用子路径时两个进程均设置相同的 `BASE_PATH`。`pnpm lint` 和 `pnpm typecheck` 分别检查代码和类型。
