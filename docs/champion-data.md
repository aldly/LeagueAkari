# 英雄与装备资源

## 数据边界

战绩、对局和个人配置页面通过[资源提供器](../src/renderer-shared/providers/akari-resource/akari.ts)获取英雄、装备、符文、召唤师技能和强化符文资料。资源提供器按字段选择客户端数据或 GTIMG 补充资源。个人符文及技能配置由[自动配置模块](../src/main/shards/auto-champ-config/)处理。

[GTIMG 数据源](../src/shared/data-sources/gtimg/)负责请求路径和取消信号，[响应类型](../src/shared/data-sources/gtimg/responses.ts)描述原始字段。[适配器](../src/shared/data-adapter/gtimg/)把列表和目录转换成应用使用的结构。上游格式变化时，一起检查原始类型、转换和样本测试。

## 查询与空数据

[主进程](../src/main/shards/extra-assets/asset-refresh-controller.ts)根据远程开关 `extra-assets.gtimg` 管理刷新任务。关闭开关或释放模块时，取消请求与定时器并清空缓存。等待中的请求完成后，先确认任务没有取消再发布数据。

主窗口和副窗口通过[状态同步](../src/renderer-shared/shards/extra-assets/state-sync.ts)共用资源。某个目录加载失败时，其他目录仍可用。资源缺失时沿用资源提供器的名称、图标和 ID 回退逻辑。

## 海克斯大乱斗

[海克斯数据源](../src/main/shards/hextech/data-source.ts)按版本和批次校验 [aramhex-data](https://github.com/czgreat/aramhex-data) 的普通模式统计、GTIMG 英雄目录和强化名称。单英雄持有胜率、全体持有率和 [arammayhem.com](https://arammayhem.com/data/) 的跨英雄选取率分别展示。只有统计范围相同、时间窗不重叠且英雄与强化身份一致时，才展示上期数值。统计组合按单项数据生成，没有整套胜率。

[加载器](../src/main/shards/hextech/data-loader.ts)从 `resources/hextech` 读取内置数据，在 `AkariConfig/hextech-main` 保存校验通过的更新。空闲时每小时检查一次，进入选人或对局时取消。个人套路保存在 Akari 设置库，版本变化时仅过滤展示内容，保留原稿。

[发布流程](../.github/workflows/hextech-data.yml)默认只在手动触发时校验。选择 `publish` 可将公开统计和目录发布至 `hextech-data` 分支，仓库变量 `HEXTECH_PUBLISH=true` 可启用定时发布。客户端的自定义仓库填写可公开读取的 `所有者/仓库名`，留空则直接读取上游。旧版目录不兼容时保留原来的 `latest.json`。发布流程不包含本地攻略、图标文件或用户数据，数据许可与来源见 `revision.json`。
