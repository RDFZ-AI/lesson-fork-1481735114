<!-- RDFZ lesson integration -->
# 化学启思接入说明

本候选使用 shared 模式的 service 配方，bridge=true、schoolData=true、useRuntime=true。根 index.html 加载 src/main.tsx；现有 build 依次执行 TypeScript 检查、Vite 构建和 scripts/build-server.mjs。未新增配方记录文件或替换教学入口。

legacy/index.html 是旧版静态实现，但其核心功能仍需浏览器配置供应商密钥并直连模型；它不是当前 README 指定的教学入口，本候选不发布 legacy。当前前端构建产物为 dist，包含入口、打包资源和 public/exam-bank.json。服务产物为 dist-server/index.mjs 及其同目录下 rdfz-runtime/server.cjs。官方 SDK 由平台提供，不在候选中重写。发布后服务入口的相对 SDK 导入仍在 server 目录内，不依赖源码树、仓库依赖或 dist 的兄弟目录。

## 身份及匿名交互

src/lib/identity.ts 在真实启动入口加载，先监听宿主消息，再读取 api/session。服务端会话从当前请求的 context.student 和 context.teacher 返回。消息同时检查来源窗口和同源 origin；身份字段规范化后去重。变化或退出会取消模型请求、失效旧会话读取、清理当前诊断与对话状态并重新确认会话；不刷新 iframe。身份确认不阻塞首次 React 渲染、页签、教材勾选、图片预览、静态题库或本机历史。

只有用户主动执行诊断、生成引导、提交思考、追问或总结时才可能打开身份框。requestLessonLogin 位于 src/lib/identity.ts，未来按钮可显式导入并在点击处理器中调用 requestLessonLogin()。需身份操作可使用 if (!await requireIdentity(true)) return；取消登录后本次操作停止，用户可稍后重试。confirmIdentity() 重新读取服务端会话，返回是否确认学生或教师身份，不会打开登录框。自动题库匹配传入 interactive=false，匿名时保留全库练习且不弹窗。

业务授权只信任服务端每次请求的 context。api/chat 在调用模型前校验当前身份及 dataScope，不信任消息快照或浏览器传入的用户 ID；api/health 在身份和数据初始化之前返回就绪状态。现有课件没有教师管理页面或教师角色操作，本次不创建。未来新增按身份提交、附件或个人云端记录时，必须在业务请求中校验所有者及教师权限，并在身份确认后使用 context.dataScope.dataRoot；不得使用进程全局身份或目录。

## 模型

server/index.mjs 的 api/chat 是当前模型调用点，使用当前请求注入的 runtimeServices.chatCompletion({ messages, signal: request.signal })，读取 result.content。调用方式示例：const result = await runtimeServices.chatCompletion({ messages: [{ role: 'user', content: '解释氧化还原反应' }], signal: request.signal }); const text = result.content。不得缓存 runtimeServices 到请求结束之后。

图片诊断保留原提示词、文本和题图，服务端将浏览器 data URL 转为 { type: 'image', image: { data, mimeType } }；引导、解析、追问、总结和真题筛选沿用原有提示词。当前为非流式流程，未添加流式或后台任务。供应商地址、密钥、固定模型和 temperature 不再发送给上游；浏览器原调用签名中的温度参数仅为兼容既有调用点保留。实际模型由平台选择。没有新增录音或其他模型能力。

## 本机数据和发布路径

IndexedDB 历史保持原本的浏览器本机记录能力，不上传、不按平台身份自动认领，也不宣称已同步到班级。身份变化清理当前会话及模型匹配缓存的有效范围，不删除原有本机历史。后端不保存题图、附件或个人文件，因此无需创建业务数据目录、锁或调度器。

Vite 优先读取 NEXT_PUBLIC_BASE_PATH 并规范化构建基址。API 地址从当前 HTML 文档目录解析，兼容无尾斜杠挂载根、显式 index.html 和教师前缀；题库继续使用构建基址。已搜索入口及组件中的 href、location 和路由调用；现有教学导航为 React 页签，没有开放的 HTML 子页往返链路。旧版页面不在发布布局中。

## 核对范围

本次仅作目录、源码、调用点与发布布局的只读核对，没有安装依赖、执行仓库脚本、构建或启动服务。需在平台提供 SDK 后执行现有 build，并在实际宿主中检查匿名浏览、取消登录、单次主动登录、重复快照、学生切换与退出，以及图片诊断和多轮学习的模型返回。README 原供应商环境配置描述适用于原实现，平台接入以本说明为准。
