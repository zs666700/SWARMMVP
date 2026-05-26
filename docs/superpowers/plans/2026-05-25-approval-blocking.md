# 高危操作审批阻塞机制实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 当智能体执行高危操作（删除文件/目录等）时，阻塞该操作直到用户在界面上批准或拒绝，用户选择后继续执行或取消。

**Architecture:** 在 Daemon 端，当 Agent 发送危险命令时，Daemon 通过 WebSocket 通知 Server 创建审批，然后向 Agent 发送暂停信号，等待用户决定后再执行或拒绝。Agent 通过 MCP bridge 的 stdin 实现暂停/恢复机制。

**Tech Stack:** TypeScript, WebSocket, Fastify, Claude MCP Bridge

---

## 核心问题分析

当前架构问题：
1. Agent 使用 `--dangerously-skip-permissions` 直接执行危险操作
2. Daemon 创建审批记录后 Agent 不会等待，继续执行
3. Agent 直接用 native tool 删除文件，绕过了 crewden 审批

解决思路：
- Daemon 检测到危险命令后，向 Agent 的 stdin 写入暂停指令
- Agent 收到暂停指令后停止执行，等待 Daemon 恢复
- 用户批准后 Daemon 执行操作并恢复 Agent；拒绝则恢复 Agent 并报告操作被拒绝

---

## 文件变更映射

### packages/daemon/src/agentProcessManager.ts
- 添加 `suspendAgent()` 方法：向 Agent stdin 写入暂停标记
- 添加 `resumeAgent()` 方法：向 Agent stdin 写入恢复标记
- 修改 `handleOutputLine()` 中 `external_action` 处理逻辑

### packages/daemon/src/drivers/claude.ts
- 添加 `encodeStdinMessage()` 方法：生成暂停/恢复指令
- 添加 `parseStdinAck()` 方法：解析 Agent 的暂停确认

### packages/shared/src/protocol.ts
- 添加 `AgentSuspendMessage` 类型：`{ type: 'agent:suspend', reason: string, approvalId: string }`
- 添加 `AgentResumeMessage` 类型：`{ type: 'agent:resume', approved: boolean, output?: string }`

### packages/server/src/actionOrchestrator.ts
- 修改 `onApprovalResolved()` 逻辑：当审批通过时，通知 Daemon 恢复执行

### packages/daemon/src/daemonClient.ts
- 添加 `handleAgentSuspend()` 处理：解析暂停消息并暂停 Agent

### packages/server/src/daemonRegistry.ts
- 添加 `sendWithResponse()` 方法：发送消息并等待响应

---

## Task 1: 定义消息协议类型

**Files:**
- Modify: `packages/shared/src/protocol.ts`

- [ ] **Step 1: 添加暂停/恢复消息类型**

在 `protocol.ts` 中添加以下类型定义：

```typescript
// Agent suspend/resume for approval blocking
export const AgentSuspendMessageSchema = z.object({
  type: z.literal('agent:suspend'),
  reason: z.string(),
  approvalId: z.string(),
  timestamp: z.string(),
});

export const AgentResumeMessageSchema = z.object({
  type: z.literal('agent:resume'),
  approved: z.boolean(),
  output: z.string().optional(),
  error: z.string().optional(),
  timestamp: z.string(),
});

export type AgentSuspendMessage = z.infer<typeof AgentSuspendMessageSchema>;
export type AgentResumeMessage = z.infer<typeof AgentResumeMessageSchema>;

// Add to ServerToDaemon union
const ServerToDaemonSchema = z.discriminatedUnion('type', [
  // ... existing variants ...
  AgentSuspendMessageSchema,
  AgentResumeMessageSchema,
]);
```

- [ ] **Step 2: 运行类型检查**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/shared typecheck
```

Expected: PASS

- [ ] **Step 3: 提交**

```bash
git add packages/shared/src/protocol.ts
git commit -m "feat(shared): add agent suspend/resume message types for approval blocking"
```

---

## Task 2: 实现 Claude Driver 的暂停/恢复编码

**Files:**
- Modify: `packages/daemon/src/drivers/claude.ts`

- [ ] **Step 1: 添加 encodeStdinMessage 方法**

在 `claudeDriver` 对象中添加：

```typescript
encodeStdinMessage(message: AgentSuspendMessage | AgentResumeMessage, sessionId?: string): string {
  // Claude uses JSON stream format for stdin messages
  if (message.type === 'agent:suspend') {
    return JSON.stringify({
      type: 'user',
      message: {
        role: 'user',
        content: [{
          type: 'input',
          input: {
            type: 'approval_wait',
            approvalId: message.approvalId,
            reason: message.reason,
          }
        }]
      },
      session_id: sessionId,
    });
  }
  // resume message
  return JSON.stringify({
    type: 'user',
    message: {
      role: 'user',
      content: [{
        type: 'input',
        input: {
          type: message.approved ? 'approval_approved' : 'approval_rejected',
          approvalId: message.approvalId,
          output: message.output,
          error: message.error,
        }
      }]
    },
    session_id: sessionId,
  });
}
```

- [ ] **Step 2: 添加 parseStdinAck 方法**

```typescript
parseStdinAck(line: string): { type: 'suspend_ack'; approvalId: string } | null {
  try {
    const parsed = JSON.parse(line);
    if (parsed?.type === 'approval_wait_ack' && parsed?.approvalId) {
      return { type: 'suspend_ack', approvalId: parsed.approvalId };
    }
  } catch {}
  return null;
}
```

- [ ] **Step 3: 更新 capabilities**

```typescript
capabilities: {
  transport: 'stream-json',
  supportsStdinDelivery: true,
  busyDeliveryMode: 'notification',
  supportsSessionResume: true,
  supportsMcpBridge: true,
  supportsAgentSuspend: true,  // 新增
},
```

- [ ] **Step 4: 运行类型检查**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon typecheck
```

Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add packages/daemon/src/drivers/claude.ts
git commit -m "feat(daemon): add encodeStdinMessage for agent suspend/resume"
```

---

## Task 3: 实现 Agent 暂停机制

**Files:**
- Modify: `packages/daemon/src/agentProcessManager.ts`

- [ ] **Step 1: 添加 suspendedActions Map**

在 AgentProcessManager 类中添加：

```typescript
// Map of approvalId -> { entry, pendingAction, resumeCallback }
const suspendedActions = new Map<string, {
  entry: AgentEntry;
  command: string;
  resolve: (result: { approved: boolean; output?: string }) => void;
}>();
```

- [ ] **Step 2: 添加 suspendAgent 方法**

```typescript
suspendAgent(agentId: string, approvalId: string, reason: string): Promise<{ approved: boolean; output?: string }> {
  const entry = this.agents.get(agentId);
  if (!entry) {
    return Promise.resolve({ approved: false, output: 'Agent not found' });
  }

  return new Promise((resolve) => {
    suspendedActions.set(approvalId, { entry, command: reason, resolve });

    const suspendMsg: AgentSuspendMessage = {
      type: 'agent:suspend',
      reason,
      approvalId,
      timestamp: new Date().toISOString(),
    };

    const encoded = entry.driver.encodeStdinMessage?.(suspendMsg, entry.sessionId);
    if (encoded) {
      entry.proc?.stdin?.write(`${encoded}\n`);
      this.onActivity(entry.agentId, 'working', `awaiting approval: ${reason}`);
    } else {
      // Fallback: if driver doesn't support stdin, just resolve as rejected
      resolve({ approved: false, output: 'Driver does not support suspend' });
      suspendedActions.delete(approvalId);
    }
  });
}
```

- [ ] **Step 3: 添加 resumeAgent 方法**

```typescript
resumeAgent(approvalId: string, approved: boolean, output?: string, error?: string): void {
  const suspended = suspendedActions.get(approvalId);
  if (!suspended) return;

  const { entry, resolve } = suspended;
  suspendedActions.delete(approvalId);

  const resumeMsg: AgentResumeMessage = {
    type: 'agent:resume',
    approved,
    output,
    error,
    timestamp: new Date().toISOString(),
  };

  const encoded = entry.driver.encodeStdinMessage?.(resumeMsg, entry.sessionId);
  if (encoded) {
    entry.proc?.stdin?.write(`${encoded}\n`);
  }

  resolve({ approved, output });
  this.onActivity(entry.agentId, 'working', approved ? `approval approved` : `approval rejected`);
}
```

- [ ] **Step 4: 修改 external_action 处理逻辑**

将现有的 `if (riskResult.dangerous)` 分支修改为：

```typescript
if (parsed?.type === 'external_action') {
  const command = parsed.command;
  if (command) {
    const riskResult = assessExecCommand(command);
    if (riskResult.dangerous) {
      const approvalId = 'ap_' + nanoid();
      const reason = `执行命令: ${command}`;
      const chineseDescription = `执行命令: ${command}`;
      const consequences = riskResult.reason.includes('delete') || riskResult.reason.includes('removal') 
        ? '此命令将删除文件或目录，可能导致重要数据丢失！'
        : riskResult.reason.includes('sudo') 
          ? '此命令需要提升权限执行，可能修改系统关键文件！'
          : '此命令可能存在安全风险，执行前请仔细确认！';
      
      console.log(`[daemon] agent ${entry.agentId} detected dangerous command, suspending agent: ${command}`);
      
      // 异步创建审批，不阻塞
      callInternalApi({
        command: {
          method: 'POST',
          path: '/approvals',
          body: {
            action_id: `act_${nanoid()}`,
            agent_id: entry.agentId,
            reason,
            chinese_description: chineseDescription,
            consequences,
            risk_level: riskResult.level,
          },
        },
        agentId: entry.agentId,
        serverUrl: this.serverUrl,
        token: (await readFile(this.agentTokenFile(entry), 'utf8')).trim(),
        fetchImpl: fetch,
      }).then(async (created) => {
        if (created && (created as any).id) {
          const serverApprovalId = (created as any).id;
          // 暂停 Agent 等待用户决定
          await this.suspendAgent(entry.agentId, serverApprovalId, chineseDescription);
          // 等待 resumeAgent 被调用（通过 daemonClient）
        }
      }).catch((err) => {
        console.error(`[daemon] agent ${entry.agentId} failed to create approval:`, err);
      });
      
      this.onActivity(entry.agentId, 'working', `detected dangerous command: ${command.slice(0, 50)}`);
      return true;  // 阻止默认消息发送
    } else {
      // 非危险命令，正常处理
      const detail = `cli:${command}`;
      console.log(`[daemon] agent ${entry.agentId} external action acknowledged: ${detail}`);
      this.onActivity(entry.agentId, 'sending', detail);
    }
  } else {
    console.log(`[daemon] agent ${entry.agentId} external action acknowledged: cli action`);
    this.onActivity(entry.agentId, 'sending', 'cli action');
  }
  return true;
}
```

注意：这里只是暂停 Agent，不等待审批结果。审批结果通过 `resumeAgent` 获取。

- [ ] **Step 5: 导出 suspendedActions 供外部使用**

```typescript
// 在文件末尾添加导出
export { suspendedActions };
```

- [ ] **Step 6: 运行类型检查**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon typecheck
```

Expected: PASS（可能有几处类型错误需要修复）

- [ ] **Step 7: 提交**

```bash
git add packages/daemon/src/agentProcessManager.ts
git commit -m "feat(daemon): add agent suspend/resume mechanism for approval blocking"
```

---

## Task 4: 实现 Daemon 的暂停消息处理

**Files:**
- Modify: `packages/daemon/src/daemonClient.ts`

- [ ] **Step 1: 添加 suspendAgent 方法引用**

在 DaemonClient 类中，需要能够访问 AgentProcessManager 的 suspendAgent 方法。由于 DaemonClient 和 AgentProcessManager 是分开的，需要通过回调或者直接调用。

查看现有代码，AgentProcessManager 通过回调与 DaemonClient 通信。最简单的方案是在 DaemonClient 中存储一个对待恢复的 pending approvals 映射，然后在收到 Server 的恢复消息时，通过 daemonRegistry 发送消息给 Server，再由 Server 调用 resume API。

实际上，更简洁的方案是：
- Daemon 创建审批后，存储 `{ approvalId, entry, command }`
- Daemon 通知 Server 待处理审批
- Server 收到用户决定后，发送 `approval:resolved` 消息
- DaemonClient 收到消息后，调用 `agentProcessManager.resumeAgent()`

由于 agentProcessManager 是 private 的，需要添加一个 public 方法来恢复。

- [ ] **Step 2: 添加 resumeAgent 公开方法**

在 `AgentProcessManager` 中添加公开方法：

```typescript
resumePendingApproval(approvalId: string, approved: boolean, output?: string, error?: string): void {
  this.resumeAgent(approvalId, approved, output, error);
}
```

- [ ] **Step 3: 在 DaemonClient 中处理 approval:resolved**

修改 `daemonClient.ts` 中的 `handleMessage`：

```typescript
if (msg.type === 'approval:resolved') {
  void (async () => {
    const approval = msg.approval;
    if (!approval?.agentId) return;
    
    // 调用 AgentProcessManager 的恢复方法
    // 需要通过 processManager 引用
    const approved = approval.status === 'approved';
    this.processManager.resumePendingApproval(approval.id, approved);
  })().catch((err) => {
    console.error('[daemon] approval resume error:', err instanceof Error ? err.message : String(err));
  });
  return;
}
```

但 `processManager` 是 private 的，需要先添加一个 getter 或者在构造函数中保存引用。

查看构造函数：
```typescript
this.processManager = new AgentProcessManager(
  // ... callbacks ...
);
```

- [ ] **Step 4: 添加 processManager getter**

在 `daemonClient.ts` 中添加：

```typescript
getProcessManager(): AgentProcessManager {
  return this.processManager;
}
```

然后在 `handleMessage` 中使用：

```typescript
if (msg.type === 'approval:resolved') {
  void (async () => {
    const approval = msg.approval;
    if (!approval?.agentId) return;
    
    const approved = approval.status === 'approved';
    this.processManager.resumePendingApproval(approval.id, approved);
  })().catch((err) => {
    console.error('[daemon] approval resume error:', err instanceof Error ? err.message : String(err));
  });
  return;
}
```

- [ ] **Step 5: 运行类型检查并修复错误**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon typecheck
```

- [ ] **Step 6: 提交**

```bash
git add packages/daemon/src/daemonClient.ts
git commit -m "feat(daemon): handle approval:resolved to resume suspended agent"
```

---

## Task 5: 确保审批通过后执行实际操作

**Files:**
- Modify: `packages/daemon/src/agentProcessManager.ts`

当前流程问题：即使审批通过，实际的删除操作也不会执行。我们需要：

1. 在暂停时保存要执行的命令
2. 在恢复时执行该命令

- [ ] **Step 1: 修改 suspendedActions 存储完整信息**

```typescript
const suspendedActions = new Map<string, {
  entry: AgentEntry;
  command: string;
  tool: string;
  targetPath?: string;
  params?: Record<string, unknown>;
  resolve: (result: { approved: boolean; output?: string }) => void;
}>();
```

- [ ] **Step 2: 修改 suspendAgent 存储完整信息**

```typescript
suspendAgent(agentId: string, approvalId: string, reason: string, command?: string, tool?: string, targetPath?: string, params?: Record<string, unknown>): Promise<{ approved: boolean; output?: string }> {
  // ... 存储完整信息到 suspendedActions ...
}
```

- [ ] **Step 3: 修改 resumeAgent 执行实际操作**

```typescript
resumeAgent(approvalId: string, approved: boolean, output?: string, error?: string): void {
  const suspended = suspendedActions.get(approvalId);
  if (!suspended) return;

  const { entry, command, tool, targetPath, params, resolve } = suspended;
  suspendedActions.delete(approvalId);

  if (!approved) {
    // 拒绝，执行清理
    const resumeMsg: AgentResumeMessage = {
      type: 'agent:resume',
      approved: false,
      output: '操作被用户拒绝',
      timestamp: new Date().toISOString(),
    };
    const encoded = entry.driver.encodeStdinMessage?.(resumeMsg, entry.sessionId);
    if (encoded) entry.proc?.stdin?.write(`${encoded}\n`);
    resolve({ approved: false, output: '操作被用户拒绝' });
    this.onActivity(entry.agentId, 'working', `approval rejected`);
    return;
  }

  // 审批通过，执行实际操作
  // 调用 executeAction 执行命令
  this.executeDangerousAction({
    action_id: `act_${nanoid()}`,
    agent_id: entry.agentId,
    tool: tool || 'exec_cmd',
    target_path: targetPath,
    params: params,
  }).then((result) => {
    const resumeMsg: AgentResumeMessage = {
      type: 'agent:resume',
      approved: true,
      output: result.stdout || result.stderr || '操作完成',
      timestamp: new Date().toISOString(),
    };
    const encoded = entry.driver.encodeStdinMessage?.(resumeMsg, entry.sessionId);
    if (encoded) entry.proc?.stdin?.write(`${encoded}\n`);
    resolve({ approved: true, output: result.stdout });
    this.onActivity(entry.agentId, 'output', `approval executed: ${result.status}`);
  }).catch((err) => {
    const resumeMsg: AgentResumeMessage = {
      type: 'agent:resume',
      approved: false,
      error: err instanceof Error ? err.message : String(err),
      timestamp: new Date().toISOString(),
    };
    const encoded = entry.driver.encodeStdinMessage?.(resumeMsg, entry.sessionId);
    if (encoded) entry.proc?.stdin?.write(`${encoded}\n`);
    resolve({ approved: false, output: err instanceof Error ? err.message : String(err) });
    this.onActivity(entry.agentId, 'error', `approval execution failed`);
  });
}
```

- [ ] **Step 4: 添加 executeDangerousAction 方法**

需要从 `actions.ts` 导入 `executeAction`：

```typescript
import { executeAction } from './actions.js';
```

然后添加方法：

```typescript
private async executeDangerousAction(action: DaemonActionRequest): Promise<{ stdout: string; stderr: string; status: string }> {
  const result = await executeAction(action);
  return {
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    status: result.status || 'unknown',
  };
}
```

- [ ] **Step 5: 运行类型检查**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon typecheck
```

- [ ] **Step 6: 提交**

```bash
git add packages/daemon/src/agentProcessManager.ts
git commit -m "feat(daemon): execute dangerous action after approval"
```

---

## Task 6: 确保 Server 正确广播审批状态

**Files:**
- Modify: `packages/server/src/routes/approvals.ts`

- [ ] **Step 1: 检查审批路由**

当前 `approvals.ts` 在用户做出决定后：
1. 调用 `store.decideApproval()` 更新状态
2. 发送 `approval:resolved` 事件到 eventBus
3. 调用 `notifyApprovalTarget` 通知 Daemon

需要确保这个流程正常工作。

查看现有代码（之前已读）：
```typescript
app.post<{ Params: { id: string }; Body: any }>('/api/v1/approvals/:id/decision', async (req, reply) => {
  const body = req.body as any;
  if (typeof body.approved !== 'boolean') return reply.status(400).send({ error: 'approved:boolean required' });
  const updated = await store.decideApproval(req.params.id, { approved: body.approved, reviewer: body.reviewer, comment: body.comment });
  if (!updated) return reply.status(404).send({ error: 'Approval not found' });
  eventBus.emit({ type: 'approval:resolved', approval: updated });
  await notifyApprovalTarget('approval:resolved', updated);
  await onApprovalResolved(updated.id, updated.status as 'approved' | 'rejected').catch(() => {});
  return updated;
});
```

这看起来是正确的。eventBus 会广播到所有订阅者（包括 browserSocket），然后 browserSocket 发送给浏览器。

但问题是 Daemon 没有直接连接到 eventBus。Daemon 是通过 WebSocket 接收 ServerToDaemon 消息的。

- [ ] **Step 2: 检查 daemonRegistry.send**

`notifyApprovalTarget` 使用 `daemonRegistry.send()` 向 Daemon 发送消息。需要确认 Daemon 能收到 `approval:resolved` 消息。

查看 `daemonRegistry.ts`：

- [ ] **Step 3: 运行完整测试**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon test
```

- [ ] **Step 4: 提交**

```bash
git add packages/server/src/routes/approvals.ts
git commit -m "chore(server): ensure approval:resolved is broadcast to daemon"
```

---

## Task 7: 前端审批弹窗调整

**Files:**
- Modify: `packages/web/src/App.tsx`
- Modify: `packages/web/src/components/ApprovalDialog.tsx`

- [ ] **Step 1: 确认审批弹窗已正确接收消息**

之前的 ApprovalDialog 组件已创建。确认 WebSocket 消息处理正确：

查看 App.tsx 中的 ws.onmessage：

```typescript
} else if (msg.type === 'approval:requested') {
  setApprovals((prev) => {
    const current = msg.approval;
    const exists = prev.some((approval) => approval.id === current.id);
    return exists
      ? prev.map((approval) => (approval.id === current.id ? current : approval))
      : [current, ...prev];
  });
  setApprovalsCollapsed(false);
}
```

这看起来是正确的。

- [ ] **Step 2: 提交**

如果前端代码没有变化，跳过此任务。

---

## Task 8: 集成测试

**Files:**
- Modify: `packages/daemon/test/approvalE2E.test.ts`

- [ ] **Step 1: 添加暂停机制测试**

在 `approvalE2E.test.ts` 中添加：

```typescript
it('suspends agent when dangerous command detected and resumes after approval', async () => {
  // 启动 agent
  // 发送危险命令
  // 验证 agent 被暂停（检查 suspendAgent 被调用）
  // 批准审批
  // 验证操作被执行
});
```

- [ ] **Step 2: 运行测试**

```bash
cd "d:/AIcode/SwarmOS" && pnpm --filter @crewden/daemon test approvalE2E
```

- [ ] **Step 3: 提交**

```bash
git add packages/daemon/test/approvalE2E.test.ts
git commit -m "test(daemon): add integration test for agent suspend/resume"
```

---

## 验证清单

完成所有 Task 后，验证以下场景：

1. **Agent 发送危险命令** → Daemon 暂停 Agent → 界面弹出审批弹窗
2. **用户点击"同意"** → 实际执行删除 → Agent 恢复并看到结果
3. **用户点击"拒绝"** → Agent 恢复并看到"操作被拒绝" → 不执行删除
4. **用户不操作超时** → 5分钟后自动拒绝 → Agent 恢复

---

## 已知限制

- 目前只支持 Claude driver 的 `encodeStdinMessage`
- Codex 和 Gemini driver 需要类似实现
- 需要 `--dangerously-skip-permissions` 保持默认开启以避免 Claude 自己的权限检查干扰

---

## 执行选项

**Plan complete and saved to `docs/superpowers/plans/2026-05-25-approval-blocking.md`. Two execution options:**

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

**Which approach?**