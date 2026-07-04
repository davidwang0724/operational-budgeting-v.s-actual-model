import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "./db.js";

const SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const TOKEN_TTL = "12h";

export type Role = "admin" | "editor" | "viewer";
export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  department: string | null;
}

// 请求上携带登录用户
export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);

export async function login(username: string, password: string) {
  const u = await prisma.user.findUnique({ where: { username } });
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) return null;
  const user: AuthUser = {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role as Role,
    department: u.department,
  };
  const token = jwt.sign(user, SECRET, { expiresIn: TOKEN_TTL });
  return { token, user };
}

// 校验 token，把用户挂到 req.user
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "未登录" });
  try {
    req.user = jwt.verify(token, SECRET) as AuthUser;
    next();
  } catch {
    res.status(401).json({ error: "登录已过期，请重新登录" });
  }
}

// 角色门槛：editor 可填报，admin 可管理基础数据
export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: "未登录" });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "权限不足" });
    next();
  };
}
