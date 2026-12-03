// 清除旧版保存在浏览器的模型配置，不触碰 IndexedDB 历史记录。
try {
  localStorage.removeItem('chemqi_config_v1')
  localStorage.removeItem('chemqi_config_v2')
} catch {
  /* 存储不可用时仍允许使用应用 */
}
