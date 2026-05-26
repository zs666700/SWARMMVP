import { DaemonActionRequestSchema } from '@crewden/shared';
import { lockManager } from './locks.js';
import { runWithTimeout } from './timeouts.js';
import { assessExecCommand, assessFileWritePath } from './riskPolicy.js';
import { nanoid } from 'nanoid';
import { spawn } from 'child_process';
import { mkdir, readdir, rm, readFile, writeFile } from 'fs/promises';
import { dirname, normalize } from 'path';

// Map of approvalId -> original request to resume after approval
const pendingActions = new Map<string, any>();

/** Normalize a file path to prevent lock bypass via path aliasing */
function normalizedPath(path: string): string {
  try { return normalize(path); } catch { return path; }
}

async function performExecution(execReq: any, options?: { bypassApprovalCheck?: boolean }) {
  const timeoutSeconds = Number(execReq.params?.timeoutSeconds ?? 60);
  let execPromise: Promise<any> & { child?: any };

  if (execReq.tool === 'exec_cmd') {
    const command = execReq.params?.command;
    if (typeof command !== 'string') {
      return {
        action_id: execReq.action_id,
        status: 'error',
        error_type: 'InvalidCommand',
        stderr: 'exec_cmd requires params.command string',
        timestamp: new Date().toISOString(),
      };
    }

    // Only actually execute when explicitly allowed to avoid unsafe runs in CI/dev
    if (process.env.E2E_ALLOW_EXEC !== 'true') {
      // simulated execution
      execPromise = (async () => ({ stdout: `[simulated] ${command}`, stderr: '' }))() as Promise<any>;
    } else {
      execPromise = new Promise((resolve, reject) => {
        const child = spawn(command, { shell: true });
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', (b) => { stdout += b.toString(); });
        child.stderr?.on('data', (b) => { stderr += b.toString(); });
        child.on('error', (err) => reject(err));
        child.on('close', (code, signal) => resolve({ stdout, stderr, code, signal }));
        execPromise.child = child;
      }) as Promise<any> & { child?: any };
    }
  } else if (execReq.tool === 'dir_mkdir') {
    const dirPath = execReq.params?.path;
    if (typeof dirPath !== 'string') {
      return { action_id: execReq.action_id, status: 'error', error_type: 'InvalidParam', stderr: 'dir_mkdir requires params.path string', timestamp: new Date().toISOString() };
    }
    execPromise = (async () => {
      await mkdir(dirPath, { recursive: true });
      return { stdout: `created directory: ${dirPath}`, stderr: '' };
    })() as Promise<any>;
  } else if (execReq.tool === 'dir_readdir') {
    const dirPath = execReq.params?.path ?? '.';
    execPromise = (async () => {
      const entries = await readdir(dirPath, { withFileTypes: true });
      const listing = entries.map((e) => `${e.isDirectory() ? 'd' : '-'} ${e.name}`).join('\n');
      return { stdout: listing, stderr: '' };
    })() as Promise<any>;
  } else if (execReq.tool === 'dir_rm') {
    const dirPath = execReq.params?.path;
    if (typeof dirPath !== 'string') {
      return { action_id: execReq.action_id, status: 'error', error_type: 'InvalidParam', stderr: 'dir_rm requires params.path string', timestamp: new Date().toISOString() };
    }
    execPromise = (async () => {
      await rm(dirPath, { recursive: true, force: true });
      return { stdout: `removed: ${dirPath}`, stderr: '' };
    })() as Promise<any>;
  } else if (execReq.tool === 'file_delete') {
    const targetPath = execReq.target_path;
    if (typeof targetPath !== 'string') {
      return { action_id: execReq.action_id, status: 'error', error_type: 'InvalidParam', stderr: 'file_delete requires target_path string', timestamp: new Date().toISOString() };
    }
    if (process.env.E2E_ALLOW_EXEC !== 'true') {
      execPromise = (async () => ({ stdout: `[simulated] deleted ${targetPath}`, stderr: '' }))() as Promise<any>;
    } else {
      execPromise = (async () => {
        await rm(targetPath, { force: true });
        return { stdout: `deleted: ${targetPath}`, stderr: '' };
      })() as Promise<any>;
    }
  } else if (execReq.tool === 'file_read') {
    const targetPath = execReq.target_path;
    if (typeof targetPath !== 'string') {
      return { action_id: execReq.action_id, status: 'error', error_type: 'InvalidParam', stderr: 'file_read requires target_path string', timestamp: new Date().toISOString() };
    }
    if (process.env.E2E_ALLOW_EXEC !== 'true') {
      execPromise = (async () => ({ stdout: `[simulated] read ${targetPath}`, stderr: '' }))() as Promise<any>;
    } else {
      execPromise = (async () => {
        const content = await readFile(targetPath, 'utf-8');
        return { stdout: content, stderr: '' };
      })() as Promise<any>;
    }
  } else if (execReq.tool === 'file_write') {
    const targetPath = execReq.target_path;
    const content = typeof execReq.params?.content === 'string' ? execReq.params.content : (typeof execReq.params?.command === 'string' ? execReq.params.command : '');
    if (typeof targetPath !== 'string') {
      return { action_id: execReq.action_id, status: 'error', error_type: 'InvalidParam', stderr: 'file_write requires target_path string', timestamp: new Date().toISOString() };
    }
    if (process.env.E2E_ALLOW_EXEC !== 'true') {
      execPromise = (async () => ({ stdout: `[simulated] wrote ${Buffer.byteLength(content, 'utf-8')} bytes to ${targetPath}`, stderr: '' }))() as Promise<any>;
    } else {
      execPromise = (async () => {
        await mkdir(dirname(targetPath), { recursive: true });
        await writeFile(targetPath, content, 'utf-8');
        return { stdout: `wrote ${Buffer.byteLength(content, 'utf-8')} bytes to ${targetPath}`, stderr: '' };
      })() as Promise<any>;
    }
  } else {
    execPromise = (async () => {
      await new Promise((r) => setTimeout(r, 200));
      return { stdout: 'ok', stderr: '' };
    })() as Promise<any>;
  }

  const res = await runWithTimeout(execPromise, timeoutSeconds * 1000, () => {
    try {
      const maybeChild = execPromise.child;
      if (maybeChild && typeof maybeChild.kill === 'function') {
        maybeChild.kill('SIGKILL');
      }
    } catch (_) {}
  });

  if (!res.ok) {
    return {
      action_id: execReq.action_id,
      status: 'timed_out',
      error_type: 'TimeoutError',
      timestamp: new Date().toISOString(),
    };
  }

  // release lock if any
  if (execReq.tool === 'file_write' && execReq.target_path) {
    try { lockManager.release(normalizedPath(execReq.target_path), execReq.agent_id ?? 'unknown'); } catch (_) {}
  }

  return {
    action_id: execReq.action_id,
    status: 'success',
    stdout: res.value.stdout,
    stderr: res.value.stderr,
    timestamp: new Date().toISOString(),
  };
}

async function createServerApproval(payload: { 
  action_id?: string; 
  agent_id?: string; 
  reason?: string;
  chineseDescription?: string;
  consequences?: string;
  riskLevel?: 'low' | 'medium' | 'high';
}) {
  const server = process.env.SERVER_URL ?? process.env.SERVER_API_URL ?? 'http://localhost:3000';
  try {
    const fetchImpl = globalThis.fetch ?? (await import('node-fetch')).default;
    const body = { 
      action_id: payload.action_id, 
      agent_id: payload.agent_id, 
      reason: payload.reason,
      chineseDescription: payload.chineseDescription,
      consequences: payload.consequences,
      riskLevel: payload.riskLevel
    };
    const res = await fetchImpl(`${server.replace(/\/$/, '')}/api/v1/approvals`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('create approval failed');
    const json = await res.json();
    return json;
  } catch (e) {
    // best-effort: return undefined to indicate local-only approval
    return undefined;
  }
}

export async function onApprovalResolved(approval: { id: string; status: string }) {
  const req = pendingActions.get(approval.id);
  if (!req) return false;
  // remove pending before executing
  pendingActions.delete(approval.id);
  if (approval.status !== 'approved') {
    // return a rejected result object for callers
    return {
      action_id: req.action_id,
      status: 'rejected',
      approval_id: approval.id,
      timestamp: new Date().toISOString(),
    };
  }
  // call performExecution to actually run the previously pending action
  const result = await performExecution(req, { bypassApprovalCheck: true });
  if (result && typeof result === 'object') {
    return { ...result, approval_id: approval.id };
  }
  return result;
}

// Execute an action with basic lock/timeout/risk handling. This is a skeleton
// to be replaced by real drivers. Returns an object conforming to
// DaemonActionResult semantics.
export async function executeAction(action: unknown) {
  const parsed = DaemonActionRequestSchema.safeParse(action);
  if (!parsed.success) {
    return {
      action_id: (action as any)?.action_id ?? 'unknown',
      status: 'error',
      error_type: 'InvalidRequest',
      stderr: JSON.stringify(parsed.error.issues),
      timestamp: new Date().toISOString(),
    };
  }

  const req = parsed.data;

  // 需要审批的操作类型
  const requiresApproval = ['file_delete', 'dir_rm', 'exec_cmd'];
  
  // 检查文件写入系统路径
  if (req.tool === 'file_write' && req.target_path && !(req as any).__approved) {
    const targetPath = req.target_path;
    const riskResult = assessFileWritePath(targetPath);
    if (riskResult.dangerous) {
      const reason = `写入系统路径: ${targetPath}`;
      const chineseDescription = `写入系统路径: ${targetPath}`;
      const consequences = '此操作可能修改系统关键配置文件，导致系统不稳定或无法正常运行！';
      const riskLevel = riskResult.level;

      // 创建审批请求
      const created = await createServerApproval({ 
        action_id: req.action_id, 
        agent_id: req.agent_id, 
        reason, 
        chineseDescription,
        consequences,
        riskLevel 
      });
      const approvalId = (created && created.id) ? created.id : ('ap_' + nanoid());
      // 保存原始请求以便审批通过后执行
      pendingActions.set(approvalId, req);
      return {
        action_id: req.action_id,
        status: 'risk_detected',
        approval_id: approvalId,
        timestamp: new Date().toISOString(),
      };
    }
  }
  
  // 检查是否需要审批
  if (requiresApproval.includes(req.tool) && !(req as any).__approved) {
    let reason: string;
    let riskLevel: 'low' | 'medium' | 'high' = 'high';
    let chineseDescription: string;
    let consequences: string;
    
    if (req.tool === 'file_delete') {
      const targetPath = req.target_path || 'unknown';
      reason = `删除文件: ${targetPath}`;
      chineseDescription = `删除文件: ${targetPath}`;
      consequences = '此操作将永久删除该文件，数据无法恢复！';
      riskLevel = 'high';
    } else if (req.tool === 'dir_rm') {
      const dirPath = req.params?.path || 'unknown';
      reason = `删除目录: ${dirPath}`;
      chineseDescription = `删除目录: ${dirPath}`;
      consequences = '此操作将永久删除该目录及其所有子文件和子目录，数据无法恢复！';
      riskLevel = 'high';
    } else if (req.tool === 'exec_cmd') {
      const cmd = req.params?.command;
      const riskResult = typeof cmd === "string" ? assessExecCommand(cmd) : null;
      if (!riskResult?.dangerous) {
        // 如果不是危险命令，直接执行
        return performExecution(req);
      }
      reason = `执行命令: ${cmd}`;
      riskLevel = riskResult.level || 'high';
      
      // 根据风险原因生成中文描述和后果
      const reasonLower = (riskResult.reason || '').toLowerCase();
      if (reasonLower.includes('windows') || reasonLower.includes('file deletion') || reasonLower.includes('directory deletion')) {
        chineseDescription = `执行删除命令: ${cmd}`;
        consequences = '此命令将删除文件或目录，可能导致重要数据丢失！';
      } else if (reasonLower.includes('recursive')) {
        chineseDescription = `执行递归删除命令: ${cmd}`;
        consequences = '此命令将递归删除文件和目录，可能导致大量数据丢失！';
      } else if (reasonLower.includes('force') || reasonLower.includes('sudo')) {
        chineseDescription = `执行强制/提权命令: ${cmd}`;
        consequences = '此命令使用强制操作或管理员权限，可能绕过安全检查！';
      } else if (reasonLower.includes('format') || reasonLower.includes('mkfs')) {
        chineseDescription = `执行磁盘格式化命令: ${cmd}`;
        consequences = '此命令将格式化磁盘，所有数据将被永久清除！';
      } else if (reasonLower.includes('force push')) {
        chineseDescription = `执行 Git 强制推送: ${cmd}`;
        consequences = '此操作可能覆盖远程仓库的历史记录，导致团队协作混乱！';
      } else if (reasonLower.includes('sql') || reasonLower.includes('drop') || reasonLower.includes('delete')) {
        chineseDescription = `执行 SQL 危险操作: ${cmd}`;
        consequences = '此 SQL 操作可能删除或修改大量数据，导致数据丢失！';
      } else if (reasonLower.includes('shutdown') || reasonLower.includes('reboot')) {
        chineseDescription = `执行系统控制命令: ${cmd}`;
        consequences = '此命令可能关闭或重启系统，影响服务运行！';
      } else if (reasonLower.includes('pipe') || reasonLower.includes('curl') || reasonLower.includes('wget')) {
        chineseDescription = `执行网络脚本命令: ${cmd}`;
        consequences = '此命令可能从网络下载并执行未知代码，存在安全风险！';
      } else {
        chineseDescription = `执行高危命令: ${cmd}`;
        consequences = '此命令被识别为高危操作，请仔细审查后再决定是否执行！';
      }
    } else {
      reason = `操作: ${req.tool}`;
      chineseDescription = `未知操作: ${req.tool}`;
      consequences = '此操作需要您的确认才能执行。';
      riskLevel = 'medium';
    }

    // 创建审批请求
    const created = await createServerApproval({ 
      action_id: req.action_id, 
      agent_id: req.agent_id, 
      reason, 
      chineseDescription,
      consequences,
      riskLevel 
    });
    const approvalId = (created && created.id) ? created.id : ('ap_' + nanoid());
    // 保存原始请求以便审批通过后执行
    pendingActions.set(approvalId, req);
    return {
      action_id: req.action_id,
      status: 'risk_detected',
      approval_id: approvalId,
      timestamp: new Date().toISOString(),
    };
  }

  // If this is a file write, try acquiring a lock before executing.
  if (req.tool === 'file_write' && req.target_path) {
    const npath = normalizedPath(req.target_path);
    const lock = lockManager.acquire(npath, req.agent_id ?? 'unknown');
    if (!lock.granted) {
      // Return waiting_lock — the server-side actionOrchestrator will retry
      // when the lock is released (via lock:update event from daemonClient).
      return {
        action_id: req.action_id,
        status: 'waiting_lock',
        lock_owner: lock.currentOwner,
        timestamp: new Date().toISOString(),
      };
    }
  }

  return performExecution(req);
}

export { pendingActions };
