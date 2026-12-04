// 仅移除旧模型配置；历史记录保留在 IndexedDB。
try {
  localStorage.removeItem('chemqi_config_v1')
  localStorage.removeItem('chemqi_config_v2')
} catch {
  /* 存储不可用时不影响启动 */
}
