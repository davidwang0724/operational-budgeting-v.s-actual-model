# 企业微信对接（第二/三阶段）

对接层已在 `client.ts` 里留好接口，业务层无需改动。启用方式：设置环境变量后把各 `TODO` 换成真实 API。

```bash
# server/.env
WECOM_ENABLED=true
WECOM_CORPID=你的企业ID
WECOM_AGENTID=自建应用AgentId
WECOM_SECRET=自建应用Secret
WECOM_TOKEN=回调Token
WECOM_AES_KEY=回调EncodingAESKey
```

## 第二阶段：登录 + 消息预警

1. **access_token**：`GET /cgi-bin/gettoken?corpid=CORPID&corpsecret=SECRET`，缓存 2 小时，提前刷新。（`getAccessToken`）
2. **OAuth 网页授权免登录**：H5 页面被企微带 `code` 打开 → `GET /cgi-bin/user/getuserinfo?access_token=..&code=..` 拿 `userid` → 查部门做权限。
3. **超预算预警推送**：`POST /cgi-bin/message/send?access_token=..`，用 `textcard` 卡片，`touser` 填申请人+预算负责人，卡片 `url` 跳回看板。（`sendAlert`）

## 第三阶段：报销审批自动流入

1. 在企业微信后台「审批」应用里配置**回调 URL**指向本服务 `POST /api/wecom/callback`。
2. **回调验签 + 解密**：企微推送带 `msg_signature/timestamp/nonce`，需按 `WECOM_TOKEN`/`WECOM_AES_KEY` 校验签名并 AES 解密，拿到 `sp_no`。（当前 `routes.ts` 的回调是简化版，接入时补上验签解密）
3. **拉明细**：`POST /cgi-bin/oa/getapprovaldetail`，body `{ sp_no }`，解析控件得到金额、费用类别、部门、申请人、附件。（`getApprovalDetail`）
4. **落库**：按 `CategoryMap` 把「报销费用类别」映射到「预算科目」，生成 `status=pending` 的实际发生记录；找不到映射则标注「预算外，待人工确认」。
5. **对账兜底**：定时用 `oa/getapprovalinfo` 按时间段拉单号列表补漏。

## 注意事项

- `access_token`、`jsapi_ticket` 必须缓存，否则触发限流。
- 回调地址必须先通过企微的 URL 有效性校验（GET 回显 `echostr` 的解密结果）。
- 报销单模板不同，控件结构不同：先用 `getapprovaldetail` 打印一遍真实结构，再写解析。
