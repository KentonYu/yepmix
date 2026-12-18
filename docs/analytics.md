# YepMix 使用统计

## 查看报表

在项目根目录运行以下命令。需要 Node.js 24.5 或更高版本、Cloudflare 账号 ID 和有该账号 Account Analytics Read 权限的令牌。使用环境变量 `CLOUDFLARE_ACCOUNT_ID` 和 `YEPMIX_ANALYTICS_TOKEN`，后者未设置时沿用 `CLOUDFLARE_API_TOKEN`。单独查询建议用[只读令牌](https://dash.cloudflare.com/profile/api-tokens)。不要把令牌写入前端、代码或报表。

```sh
npm run analytics
npm run analytics -- 30
```

第一条查询最近 7 天，第二条查询最近 30 天。天数范围为 1 到 90。终端显示摘要和前 15 个工具。浏览器打开本地 `reports/usage-7d.html` 或 `reports/usage-30d.html` 可查看完整表格。重新运行可刷新报表。报表含内部业务数据，已排除在 Git 和公开站点目录之外。

数据存放在 Cloudflare Workers Analytics Engine 的 `yepmix_usage`，首次写入后自动创建。[SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/) 与网站流量统计是两个不同入口。报表按 `SUM(_sample_interval)` 计算抽样加权次数。服务侧[保留三个月](https://developers.cloudflare.com/analytics/analytics-engine/limits/)，本地生成的报表需自行删除。

## 如何解读

每份打开的页面对每种浏览器事件最多上报一次。刷新或重新打开会另计。同一页重复运行、切换购买套餐只记录每类操作第一次发生时的套餐。各阶段是独立计数，同一次打开可能看到报错，也可能在改正后成功。没有用户标识，不能由这些数据还原个人轨迹、独立访客、留存或严格的用户转化率。

| 事件 | 含义 |
| --- | --- |
| view / search | 打开可见页面、使用首页搜索。搜索内容始终留在浏览器 |
| tool_start / calculation | 更改工具输入、拖入文件或生成批量结果。单项计算在编辑输入后离开输入框且没有报错时计入 |
| process_error / result_ready | 工具使用后出现校验或处理错误提示、成功生成进入额度检查的批次。示例和模板不计入生成结果 |
| free_unlock / repeat / paid_access | 用免费额度解锁、重复查看已免费解锁的批次、检测到有效付费权益 |
| paywall / unlock_click | 额度用尽时出现解锁提示、点击解锁。直接展示结算框的工具没有额外解锁点击 |
| checkout / checkout_error / access_error | 发起结算、结算请求报错、权益检查失败 |
| download | 浏览器开始下载受额度管理的文件，无法获知用户是否保存 |
| purchase | 服务端核实首次付款并更新订单，按次归入对应工具，日卡和月订阅归入 all。续费、退款和收入以 Creem 为准 |

`index1` 和 `blob2` 是固定页面名或工具 slug，`blob1` 是事件，`blob3` 是界面语言，`blob4` 是打开页面时的视口分组（small 小于 768 像素），`blob5` 是相关套餐。服务端购买事件的语言和屏幕分组为空。浏览器数据可能因关闭统计、拦截或断网丢失，也可能包含自动化访问。购买事件无法由浏览器上报，使用统计不能作为结算账本。

## 隐私和验收

仅生产域名启用浏览器上报。每批等待 4 秒或在页面隐藏时提前发送，不传 Cookie、来源网址、用户输入、持久身份或文件信息。可在[隐私设置](https://yepmix.com/zh/privacy#usage)关闭。尊重 DNT、GPC，无法读取浏览器设置时停止发送。Cloudflare 在接收端按来源 IP 临时限流，IP 不写入统计数据集。按套餐汇总的成交计数独立于浏览器统计开关。

运行 `npm test`、`npm run build` 和 `node tests/usage-browser.mjs --all`。浏览器测试在本地拦截全部请求并核对每种事件的内容，不会向正式站写入。其他浏览器回归优先使用本地预览，以免在生产环境产生测试访问量。
