<!-- RDFZ lesson integration -->
# 化学启思接入说明

本次保留 shared 模式，使用官方服务端桥接：schoolData=true、bridge=true、useRuntime=true。没有已提交的可直接浏览成品；根入口引用 src/main.tsx，需执行现有 build 脚本完成 TypeScript 检查、Vite 编译及服务文件复制。Vite 优先读取 NEXT_PUBLIC_BASE_PATH，产物为 dist/public 和 dist/server；后者包含服务入口及其官方 SDK 依赖。SDK 由平台提供，本候选不复写 SDK。宿主应以包含 public 的产物根作为服务工作目录。原 start 脚本指向的入口保持不变。

## 身份与原有教学行为

现有业务没有账号、教师界面或按身份保存的服务端数据。诊断、引导、题库匹配原本允许匿名调用模型；保留这一行为。历史和题图仍在原 chem-qisi IndexedDB 中，属于本机记录，不表示已同步，也不将这些既有记录重新解释为某个学生的私有数据。切换宿主身份不会删除这些本机记录。

src/lib/identity.ts 由真实入口 src/main.tsx 引入，预留 requestLessonLogin()。未来仅在用户主动点击登录或发起确需身份的操作时调用，例如：

```ts
import { requestLessonLogin, getLessonIdentity, refreshLessonIdentity } from './lib/identity'

async function onProtectedAction() {
  const session = await refreshLessonIdentity()
  if (!session?.student) {
    requestLessonLogin()
    return
  }
  // 此处由用户继续操作；真正的提交接口仍须服务端鉴权。
}

const current = getLessonIdentity()
```

路径应按调用文件位置调整。requestLessonLogin 只在当前 frameElement 派发 rdfz:lesson-identity，不在启动、存储、读取会话或收到快照时调用。当前没有需要新增登录按钮的业务。

会话读取 GET api/session，返回当前请求 context.student 和 context.teacher；消息快照不直接作为授权。消息监听先于首次会话读取，同时验证来源窗口和同源 origin，按身份字段值去重。首次及变化快照重新读取会话，取消旧请求并清理缓存身份，使用版本号丢弃迟到结果；不会刷新 iframe。应用挂载不等待身份读取，取消登录或会话失败不影响页签、章节选择和本机历史。当前模型及本机记录不依赖身份，因此没有学生身份专属业务请求需要取消。未来新增此类请求时须随身份切换取消，并在结果写入前复核身份版本。

未来新增按身份提交业务，必须由每次请求的 context.student/context.teacher 校验权限，身份及 dataScope 确认后才能在 context.dataScope.dataRoot 中读写文件、附件和缓存；不得信任浏览器快照。当前服务没有业务文件、上传目录、数据库、共享 FileStore 或后台任务，无需创建数据目录。

## 路径和健康检查

前端只有 React 页签，没有独立子页面、返回首页链接或路由导航。lessonURL 从实际文档 URL 取得课件挂载根，并保留适用的教师挂载前缀；无尾斜杠入口也可解析会话及模型 API。公开脚本、样式和 exam-bank.json 继续使用 Vite 构建基址。健康检查 GET /api/health 在会话和模型配置检查之前返回就绪结果，不读取业务存储或获取锁。

## 模型调用

现有调用全部经过 src/lib/ai.ts 和服务端 api/chat：图片诊断在 DiagnoseTab.tsx，引导、追问及总结在 GuideTab.tsx，题库匹配在 src/lib/examMatch.ts。保留原提示词、非流式响应、图片 data URL、错误处理、独立文本与视觉模型配置，以及调用点设置的 temperature。后台继续使用原 API_KEY、TEXT_API_KEY、VISION_API_KEY、TEXT_MODEL、VISION_MODEL、API_BASE_URL、TEXT_BASE_URL 和 VISION_BASE_URL 配置；请求退出或超时会取消上游请求。健康检查成功不代表模型供应商配置可用。

本次暂不迁移平台模型：官方接口没有原调用的 temperature 参数或按 kind 选择指定文本、视觉供应商模型的参数。后续确认允许平台统一选模及采样策略后，可在当前 api/chat 请求处理函数中使用其 runtimeServices；不得保存到全局或带出请求。文本示例：

```js
const result = await runtimeServices.chatCompletion({
  messages,
  maxTokens: 4096,
  timeoutMs: 120000,
  signal: request.signal,
})
return json(200, { content: result.content })
```

迁移视觉输入前，将现有 image_url 中的 data URL 拆为 MIME 类型和 Base64 数据，并转换为 `{type:'image',image:{data,mimeType}}`；文字块和各角色提示词继续保留。当前无流式业务，不应凭空增加流式处理。

## 核查范围

已静态核对实际入口、构建脚本、资源引用、页签导航、模型调用及本机存储。遵照只读分析限制，未安装依赖、执行仓库脚本或运行浏览器测试；候选仍需由平台执行构建和交互验收。
