/**
 * Server-side risk action strategy.
 *
 * Classifies commands by risk level so the server can independently flag
 * dangerous actions before dispatching to the daemon. The daemon performs
 * a second (last-line) check, but the server is the primary policy engine.
 */

export type RiskAssessment = {
  level: 'low' | 'medium' | 'high';
  reason: string;
  requiresApproval: boolean;
};

const DANGER_PATTERNS: Array<{ pattern: RegExp; level: RiskAssessment['level']; reason: string }> = [
  { pattern: /(?:\brm\b.*-(?:r|f|rf|fr)\b|rm\s+-[^-]*[rf])/i, level: 'high', reason: '递归删除文件 (rm -rf) - 数据将永久丢失' },
  { pattern: /\brm\b/i, level: 'high', reason: '文件删除命令 - 操作不可逆' },
  { pattern: /\b(del|erase|rd|rmdir)\b.*(\/[sfq]|-[rf])?/i, level: 'high', reason: 'Windows 文件/目录删除 - 数据将永久丢失' },
  { pattern: /(?::>|2>&1.*>)/i, level: 'high', reason: '标准输出重定向可能覆盖文件' },
  { pattern: /\bsudo\b/i, level: 'high', reason: '特权提升 (sudo) - 可能修改系统关键文件' },
  { pattern: /\bchmod\s+777\b/i, level: 'high', reason: '过于宽松的文件权限 (777)' },
  { pattern: /\bchown\b/i, level: 'high', reason: '文件所有权变更' },
  { pattern: /\bmkfs\b/i, level: 'high', reason: '文件系统格式化 - 分区数据将全部丢失' },
  { pattern: /\b(mv|cp)\b.*\/(etc|bin|sbin|boot|dev)\//i, level: 'high', reason: '修改系统目录 (etc/bin/sbin/boot/dev)' },
  { pattern: /\b(git\s+push\s+--force|git\s+push\s+-f)\b/i, level: 'medium', reason: '强制推送到远程仓库 - 可能覆盖他人提交' },
  { pattern: /\bdocker\s+(rm|rmi|system\s+prune)\b/i, level: 'medium', reason: 'Docker 资源删除' },
  { pattern: /\bnpm\s+(unpublish|deprecate)\b/i, level: 'medium', reason: 'NPM 包注册表变更' },
  { pattern: /\bDROP\s+(TABLE|DATABASE)\b/i, level: 'high', reason: 'SQL 删除表/数据库 - 数据永久丢失' },
  { pattern: /\bDELETE\s+FROM\b(?!.*\bWHERE\b)/i, level: 'high', reason: 'SQL 无条件删除 - 所有数据将被清除' },
  { pattern: /\b(shutdown|reboot|halt|poweroff)\b/i, level: 'high', reason: '系统关机/重启命令' },
  { pattern: /\b(kill|killall|pkill)\b/i, level: 'medium', reason: '进程终止命令' },
  { pattern: /\bcurl\b.*\|\s*(ba)?sh\b/i, level: 'high', reason: 'curl 管道执行 shell 脚本 - 安全风险极高' },
  { pattern: /\bwget\b.*\|\s*(ba)?sh\b/i, level: 'high', reason: 'wget 管道执行 shell 脚本 - 安全风险极高' },
  { pattern: /\beval\b/i, level: 'medium', reason: '动态代码执行' },
  { pattern: /\bexport\s+\w+\*=.*PATH\b/i, level: 'medium', reason: 'PATH 环境变量修改' },
  { pattern: /\b(?:Remove-Item|del|rmdir|rd)\s+.*-?[RrFf]/i, level: 'high', reason: 'PowerShell 递归删除 - 数据将永久丢失' },
];

// Simpler inline patterns for broader detection
const INLINE_DANGER_PATTERN = /(?:(?:\brm\b)|(?:-rf)|(?:\bsudo\b)|(?::>))/i;

function isDangerPattern(s: string): boolean {
  return INLINE_DANGER_PATTERN.test(s);
}

/** Assess the risk level of a command. */
export function assessCommandRisk(command: string): RiskAssessment {
  for (const entry of DANGER_PATTERNS) {
    if (entry.pattern.test(command)) {
      return { level: entry.level, reason: entry.reason, requiresApproval: true };
    }
  }

  if (isDangerPattern(command)) {
    return { level: 'high', reason: '命令匹配危险模式 - 可能存在安全风险', requiresApproval: true };
  }

  return { level: 'low', reason: '未检测到危险模式', requiresApproval: false };
}

/** Check if a tool + params combination requires approval. */
export function requiresApproval(tool: string, params?: Record<string, unknown>): RiskAssessment {
  if (tool === 'file_delete') {
    const targetPath = typeof params?.target_path === 'string' ? params.target_path : '';
    return { level: 'high', reason: `删除文件: ${targetPath || '未知路径'} - 数据将永久丢失且无法恢复！`, requiresApproval: true };
  }

  if (tool === 'exec_cmd') {
    const cmd = typeof params?.command === 'string' ? params.command : '';
    if (!cmd) return { level: 'low', reason: '空命令', requiresApproval: false };
    return assessCommandRisk(cmd);
  }

  if (tool === 'file_write') {
    const targetPath = typeof params?.target_path === 'string' ? params.target_path : '';
    if (/^\/(etc|bin|sbin|boot|dev|proc|sys)\//.test(targetPath)) {
      return { level: 'high', reason: `写入系统路径: ${targetPath} - 可能修改系统关键配置导致系统不稳定！`, requiresApproval: true };
    }
    return { level: 'low', reason: '标准文件写入', requiresApproval: false };
  }

  if (tool === 'dir_rm') {
    const path = typeof params?.path === 'string' ? params.path : '';
    if (/^\/(etc|bin|sbin|boot|dev|proc|sys)\//.test(path) || path === '/' || path === '/home') {
      return { level: 'high', reason: `删除系统目录: ${path} - 可能导致系统无法正常运行！`, requiresApproval: true };
    }
    return { level: 'high', reason: `删除目录: ${path} - 目录及其所有内容将被永久删除！`, requiresApproval: true };
  }

  return { level: 'low', reason: '低风险操作', requiresApproval: false };
}
