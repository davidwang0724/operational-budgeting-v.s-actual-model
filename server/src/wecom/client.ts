// 企业微信对接层（桩）。第二/三阶段把 TODO 处替换为真实 API 调用即可，
// 上层业务（routes / budgetEngine）无需改动。详见同目录 README.md。

const ENABLED = process.env.WECOM_ENABLED === "true";

export interface ApprovalDetail {
  spNo: string; // 审批单号
  period: string; // 期间
  department: string; // 部门
  segment: string; // 板块（报销单里选的）
  project: string; // 项目（报销单里选的）
  wecomCategory: string; // 报销费用类别（对应 CategoryMap.wecomCategory）
  amount: number; // 报销金额
  applicant: string; // 申请人
}

class WecomClient {
  private token: string | null = null;
  private tokenExpireAt = 0;

  // access_token：缓存 + 过期刷新（真实实现调 gettoken 接口）
  async getAccessToken(): Promise<string> {
    if (!ENABLED) return "stub-token";
    const now = Date.now();
    if (this.token && now < this.tokenExpireAt) return this.token;
    // TODO: GET /cgi-bin/gettoken?corpid=..&corpsecret=..
    this.token = "TODO-real-token";
    this.tokenExpireAt = now + 90 * 60 * 1000; // 提前于 2h 过期刷新
    return this.token;
  }

  // 拉取报销审批单明细（真实实现调 oa/getapprovaldetail 并解析控件）
  async getApprovalDetail(spNo: string): Promise<ApprovalDetail | null> {
    if (!ENABLED) {
      // 桩：返回一条示范数据，方便本地跑通「报销→待确认」链路
      return {
        spNo: spNo || "DEMO-0001",
        period: "2026",
        department: "市场部",
        segment: "华东区",
        project: "上海旗舰店",
        wecomCategory: "差旅费",
        amount: 3200,
        applicant: "张三",
      };
    }
    // TODO: POST /cgi-bin/oa/getapprovaldetail?access_token=..  body={ sp_no }
    return null;
  }

  // 发送应用消息（超预算预警）。真实实现调 message/send（textcard）
  async sendAlert(toUser: string, message: string): Promise<void> {
    if (!ENABLED) {
      console.log(`[wecom:stub] 预警 -> ${toUser}: ${message}`);
      return;
    }
    // TODO: POST /cgi-bin/message/send?access_token=..  body={ touser, agentid, textcard:{...} }
  }

  status() {
    return { enabled: ENABLED, note: ENABLED ? "已启用" : "桩模式：设 WECOM_ENABLED=true 并填入真实凭证后接入" };
  }
}

export const wecom = new WecomClient();
