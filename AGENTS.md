<!-- RDFZ lesson integration -->
# 化学启思接入说明

本候选保留 shared 模式，使用宿主身份及模型桥接。入口 index.html 引用 src/main.tsx，必须编译；没有提交可直接托管的成品。现有 build 脚本依次执行 TypeScript 检查、Vite 构建和 scripts/build-server.mjs。公开产物为 dist/public，独立服务入口为 dist/server/index.mjs。官方 SDK 由平台提供，不在候选中复写；构建时复制到 dist/server/rdfz-runtime/server.cjs，发布后入口的相对导入仍可解析。服务仅依赖 Node 内置模块和随包 SDK。

Vite 使用 NEXT_PUBLIC_BASE_PATH 配置公开资源基址。页面没有跨文档导航，三个功能区由 Zustand 标签状态切换；题库仍随 public 复制。API 在 src/lib/identity.ts 依据实际文档 URL 解析，兼容无尾斜杠挂载根、index.html 及教师挂载前缀。

## 身份与登录

src/lib/identity.ts 在首次异步会话读取之前注册宿主消息监听；同时检查 source 和 origin，按完整身份字段稳定序列化去重。首次快照重新确认服务端会话，相同快照不重置页面。切换或退出时取消旧请求、清理当前报告和对话，迟到模型结果不再交给原回调。不会刷新 iframe。初始读取失败不会阻塞 React 挂载、标签切换、上传预览、教材选择、历史查看或本地练习。

主动登录入口为 requestLessonLogin()，只供用户主动操作调用，例如：import { requestLessonLogin } from './lib/identity'; requestLessonLogin()。它向当前 frameElement 派发 rdfz:lesson-identity；不在启动、刷新、会话完成、快照通知或本机保存时调用。连续调用短时间合并，取消后允许再次主动尝试。当前模型主动操作通过 callAI 检查服务端会话，未确认身份时打开宿主选择框并停止本次请求；确认后需重新执行操作。自动专题匹配使用 interactive=false，未登录时保留原随机题流程，不弹框。

读取已确认身份使用 getLessonIdentity()；需要重新确认时 await refreshLessonIdentity()。消息内容不能作为业务授权依据。服务端每次请求仅信任 context.student、context.teacher，模型请求还要求 context.dataScope。访客类型保持不变，教师权限只来源于 context.teacher。仓库没有教师界面或服务端个人记录，本候选不新增。未来新增按身份提交、列表、详情或附件业务时，必须在每个请求中校验所有者或教师权限，并在身份确认后使用 context.dataScope.dataRoot；不得按姓名或邮箱认领旧数据。

## 存储

原 chem-qisi IndexedDB 保持本机历史语义和原访问范围，未上传、未迁移、未声明同步；切换身份不会删除本机历史。当前服务不落盘题图、对话或附件，无需创建 FileStore、数据目录或后台任务。

## 模型

所有真实调用统一经过 src/lib/ai.ts 和 server/index.mjs：图片诊断、学习引导、解析、追问、总结以及专题题目匹配。保留原提示词、上下文和前端错误处理。服务端将浏览器题图 data URL 转为 {type:'image',image:{data,mimeType}}，在当前有效请求内调用 runtimeServices.chatCompletion({messages,timeoutMs:120000,signal:request.signal}) 并读取 result.content。供应商地址、密钥、模型名和 temperature 不再参与执行，也没有直连回退。README 中旧的供应商部署配置不适用于本宿主候选。原前端视觉模型提示属于能力说明，实际模型由平台选择。

未来服务端调用同样在 startLessonApplication 的业务处理函数内传入当前 runtimeServices 和消息，例如 const result = await runtimeServices.chatCompletion({messages, signal:request.signal}); 使用 result.content。不得缓存 runtimeServices 给已结束请求后的任务。

## 健康与检查范围

只读 api/health 在身份和业务初始化之前返回就绪状态，不访问数据或模型。api/session 返回当前请求的服务端身份，不读取个人业务记录。构建配方沿用 package.json 中真实 build 脚本；没有为记录配方修改 package.json。

本次仅只读检查源码、入口引用、模型调用链和发布后导入布局，没有安装依赖、运行构建、启动服务或执行测试。候选中的登录交互及编译结果仍需由平台实际构建和浏览器验收。
