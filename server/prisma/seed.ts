import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.actualEntry.deleteMany();
  await prisma.budgetLine.deleteMany();
  await prisma.categoryMap.deleteMany();

  await prisma.budgetLine.createMany({
    data: [
      { period: "2026", department: "市场部", category: "差旅费", amount: 100000 },
      { period: "2026", department: "市场部", category: "会议费", amount: 50000 },
      { period: "2026", department: "研发部", category: "差旅费", amount: 60000 },
      { period: "2026", department: "研发部", category: "办公用品", amount: 30000 },
      { period: "2026", department: "销售部", category: "招待费", amount: 80000 },
    ],
  });

  await prisma.actualEntry.createMany({
    data: [
      // 正常
      { period: "2026", department: "研发部", category: "办公用品", amount: 12000, status: "posted", applicant: "李四" },
      // 接近预算 (near, 85%)
      { period: "2026", department: "市场部", category: "会议费", amount: 42500, status: "posted", applicant: "王五" },
      // 超预算 (over)
      { period: "2026", department: "销售部", category: "招待费", amount: 92000, status: "posted", applicant: "赵六" },
      // 预算外支出 (off_budget，无对应预算行)
      { period: "2026", department: "市场部", category: "广告费", amount: 15000, status: "posted", applicant: "王五" },
      // 待确认（来自报销，等财务维护进预算）
      { period: "2026", department: "市场部", category: "差旅费", amount: 3200, status: "pending", source: "wecom", applicant: "张三", spNo: "SP-DEMO-1" },
    ],
  });

  await prisma.categoryMap.createMany({
    data: [
      { wecomCategory: "差旅费", category: "差旅费" },
      { wecomCategory: "业务招待", category: "招待费" },
    ],
  });

  console.log("示例数据已灌入。");
}

main().finally(() => prisma.$disconnect());
