import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // 清空（开发用）
  await prisma.actualEntry.deleteMany();
  await prisma.budgetLine.deleteMany();
  await prisma.project.deleteMany();
  await prisma.segment.deleteMany();
  await prisma.department.deleteMany();
  await prisma.category.deleteMany();
  await prisma.categoryMap.deleteMany();
  await prisma.user.deleteMany();

  // 用户：管理员 / 填报 / 只读
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  await prisma.user.createMany({
    data: [
      { username: "admin", passwordHash: hash("admin123"), displayName: "管理员", role: "admin" },
      { username: "editor", passwordHash: hash("editor123"), displayName: "王填报", role: "editor", department: "市场部" },
      { username: "viewer", passwordHash: hash("viewer123"), displayName: "李查看", role: "viewer" },
    ],
  });

  // 基础数据
  await prisma.department.createMany({ data: [{ name: "市场部" }, { name: "研发部" }, { name: "销售部" }] });
  await prisma.category.createMany({
    data: [{ name: "差旅费" }, { name: "会议费" }, { name: "办公用品" }, { name: "招待费" }, { name: "广告费" }],
  });

  // 板块 → 项目（层级）
  const east = await prisma.segment.create({ data: { name: "华东区" } });
  const south = await prisma.segment.create({ data: { name: "华南区" } });
  await prisma.project.createMany({
    data: [
      { name: "上海旗舰店", segmentId: east.id },
      { name: "杭州新店", segmentId: east.id },
      { name: "深圳旗舰店", segmentId: south.id },
      { name: "广州新店", segmentId: south.id },
    ],
  });

  // 预算行
  await prisma.budgetLine.createMany({
    data: [
      { period: "2026", department: "市场部", segment: "华东区", project: "上海旗舰店", category: "差旅费", amount: 100000 },
      { period: "2026", department: "市场部", segment: "华东区", project: "上海旗舰店", category: "会议费", amount: 50000 },
      { period: "2026", department: "研发部", segment: "华东区", project: "杭州新店", category: "办公用品", amount: 30000 },
      { period: "2026", department: "销售部", segment: "华南区", project: "深圳旗舰店", category: "招待费", amount: 80000 },
    ],
  });

  // 实际发生额（覆盖各预警状态）
  await prisma.actualEntry.createMany({
    data: [
      { period: "2026", department: "研发部", segment: "华东区", project: "杭州新店", category: "办公用品", amount: 12000, status: "posted", applicant: "李四" },
      { period: "2026", department: "市场部", segment: "华东区", project: "上海旗舰店", category: "会议费", amount: 42500, status: "posted", applicant: "王五" }, // near 85%
      { period: "2026", department: "销售部", segment: "华南区", project: "深圳旗舰店", category: "招待费", amount: 92000, status: "posted", applicant: "赵六" }, // over
      { period: "2026", department: "市场部", segment: "华南区", project: "广州新店", category: "广告费", amount: 15000, status: "posted", applicant: "王五" }, // off_budget
      { period: "2026", department: "市场部", segment: "华东区", project: "上海旗舰店", category: "差旅费", amount: 3200, status: "pending", source: "wecom", applicant: "张三", spNo: "SP-DEMO-1" },
    ],
  });

  await prisma.categoryMap.createMany({
    data: [
      { wecomCategory: "差旅费", category: "差旅费" },
      { wecomCategory: "业务招待", category: "招待费" },
    ],
  });

  console.log("示例数据已灌入。登录账号：admin/admin123 · editor/editor123 · viewer/viewer123");
}

main().finally(() => prisma.$disconnect());
