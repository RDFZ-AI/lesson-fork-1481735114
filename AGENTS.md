<!-- RDFZ lesson integration -->
# 化学启思宿主接入

本候选保留 shared 模式，使用平台身份和平台模型，按 service 发布。仓库没有已编译的静态成品；教学入口是 index.html，经 src/main.tsx 挂载 React 应用。图片诊断、引导问题、作答解析、追问、总结和自动专题匹配都经过 src/lib/ai.ts 的同源 api/chat，再由 server/index.mjs 调用当前请求的 runtimeServices.chatCompletion。提示词及前端结果解析保持原流程；图片 data URL 在服务端转换为平台 image 消息。不再使用旧 README 中的供应商密钥、地址、模型名或 temperature 配置。

## 构建和布局

使用 package.json 现有 build 脚本。它依次完成 TypeScript 检查、Vite 编译和 scripts/build-server.mjs 复制。Vite 从 NEXT_PUBLIC_BASE_PATH 取得挂载基址，输出 dist/public，包含 index.html、编译资源和 exam-bank.json。服务构建同时输出 dist/server/index.mjs 和 dist/rdfz-runtime/server.cjs；官方 SDK 由宿主提供，不在候选中复写。发布包以 dist 为工作目录，使 SDK 能读取 public；Node 入口为 server/index.mjs。运行时无第三方业务依赖。只读 api/health 在鉴权及数据初始化前返回就绪状态，不要求学生、教师或模型授权。

## 身份及主动登录

src/lib/identity.ts 在模块初始化时先安装 message 监听，再读取服务端 api/session；它随真实教学入口的模型模块打包。监听只接受同源 parent 消息，按身份字段值去重。首个快照和身份变化会重新确认服务端会话；变化或退出会中止旧模型请求、使迟到结果失效并清理当前图片和学习会话。不刷新 iframe，不在启动、快照、会话读取或取消登录时弹窗。

需要身份的用户操作通过 requireLessonIdentity() 检查身份；匿名时派发宿主事件并停止本次模型操作，确认后由用户重试。未来主动登录入口可调用：import { requestLessonLogin } from '@/lib/identity'; requestLessonLogin()。该函数只应绑定用户主动操作。读取或重新确认身份可调用 await refreshLessonIdentity()。后台自动专题匹配使用非交互检查，未登录时保留原有全库练习回退，不触发登录。

api/session 的身份来自每次请求的 context.student/context.teacher；api/chat 独立检查身份及 context.dataScope，浏览器消息不能授权模型请求。后续新增提交或个人数据业务仍须服务端校验所有者与教师权限，并在身份确认后使用 context.dataScope.dataRoot，不能信任客户端用户 ID。

## 本机数据和导航

原有 chem-qisi IndexedDB 历史继续保存在本机，不按平台身份迁移、不自动认领，也未同步到班级或服务器。后台不存储题图、对话或附件，因此当前无需数据目录、存储初始化或后台任务。原有历史查看、删除、标签切换、图片预览、章节勾选和随机练习不依赖身份加载。没有教师界面，不创建教师页面。

应用只有一个 HTML 教学入口，标签切换和诊断跳转均为 React 状态变化。API 地址从实际课件挂载根解析，兼容入口无尾斜杠，并保留教师挂载前缀；公共脚本和题库继续使用构建基址。

## 验证范围

本次只读检查了入口、构建脚本、模型调用、存储和导航源码；没有执行仓库脚本、安装依赖、构建或浏览器测试。交付前应运行实际构建，并检查匿名首载及关闭登录框后练习可用、主动模型操作只触发一次登录、重复身份快照不重置页面、切换身份后旧模型结果不可回写，以及图像和文本模型响应能进入原有解析流程。
