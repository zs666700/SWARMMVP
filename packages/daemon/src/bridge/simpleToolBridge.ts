export const BRIDGE_MARKER = '[[CREWDEN_SEND_MESSAGE]]';
export const DM_BRIDGE_MARKER = '[[CREWDEN_SEND_DM]]';
export const DELEGATE_BRIDGE_MARKER = '[[CREWDEN_DELEGATE_AGENT]]';
export const CREATE_TASK_BRIDGE_MARKER = '[[CREWDEN_CREATE_TASK]]';
export const UPDATE_TASK_BRIDGE_MARKER = '[[CREWDEN_UPDATE_TASK]]';
export const SET_REMINDER_BRIDGE_MARKER = '[[CREWDEN_SET_REMINDER]]';
export const CANCEL_REMINDER_BRIDGE_MARKER = '[[CREWDEN_CANCEL_REMINDER]]';
export const CLI_ACTION_BRIDGE_MARKER = '[[CREWDEN_ACTION_SENT]]';

export type ParsedBridgeMessage = {
  content: string;
};

export type ParsedBridgeDm = {
  to: string;
  content: string;
};

export type ParsedBridgeDelegate = {
  to: string;
  content: string;
  startIfInactive?: boolean;
};

export type ParsedBridgeCreateTask = {
  title: string;
  assignee?: string;
  channel?: string;
};

export type ParsedBridgeUpdateTask = {
  taskId: string;
  status: 'todo' | 'in_progress' | 'in_review' | 'done' | 'blocked' | 'cancelled';
};

export type ParsedBridgeSetReminder = {
  message: string;
  triggerAt: string;
  channelId?: string;
};

export type ParsedBridgeCancelReminder = {
  reminderId: string;
};

export type ParsedBridgeCliAction = {
  command?: string;
};

export function parseBridgeLine(line: string): ParsedBridgeMessage | null {
  const idx = line.indexOf(BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.content === 'string') {
      return { content: parsed.content };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseDmLine(line: string): ParsedBridgeDm | null {
  const idx = line.indexOf(DM_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + DM_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.to === 'string' && typeof parsed?.content === 'string') {
      return { to: parsed.to, content: parsed.content };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseDelegateLine(line: string): ParsedBridgeDelegate | null {
  const idx = line.indexOf(DELEGATE_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + DELEGATE_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.to === 'string' && typeof parsed?.content === 'string') {
      return {
        to: parsed.to,
        content: parsed.content,
        startIfInactive: typeof parsed.startIfInactive === 'boolean' ? parsed.startIfInactive : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCreateTaskLine(line: string): ParsedBridgeCreateTask | null {
  const idx = line.indexOf(CREATE_TASK_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + CREATE_TASK_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.title === 'string' && parsed.title.trim()) {
      return {
        title: parsed.title,
        assignee: typeof parsed.assignee === 'string' ? parsed.assignee : undefined,
        channel: typeof parsed.channel === 'string' ? parsed.channel : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseUpdateTaskLine(line: string): ParsedBridgeUpdateTask | null {
  const idx = line.indexOf(UPDATE_TASK_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + UPDATE_TASK_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    const validStatuses = new Set(['todo', 'in_progress', 'in_review', 'done', 'blocked', 'cancelled']);
    if (typeof parsed?.taskId === 'string' && validStatuses.has(parsed.status)) {
      return { taskId: parsed.taskId, status: parsed.status };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseReminderLine(line: string): ParsedBridgeSetReminder | null {
  const idx = line.indexOf(SET_REMINDER_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + SET_REMINDER_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.message === 'string' && parsed.message.trim() && typeof parsed.triggerAt === 'string' && parsed.triggerAt.trim()) {
      return {
        message: parsed.message,
        triggerAt: parsed.triggerAt,
        channelId: typeof parsed.channelId === 'string' ? parsed.channelId : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCancelReminderLine(line: string): ParsedBridgeCancelReminder | null {
  const idx = line.indexOf(CANCEL_REMINDER_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + CANCEL_REMINDER_BRIDGE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (typeof parsed?.reminderId === 'string' && parsed.reminderId.trim()) {
      return { reminderId: parsed.reminderId };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCliActionLine(line: string): ParsedBridgeCliAction | null {
  const idx = line.indexOf(CLI_ACTION_BRIDGE_MARKER);
  if (idx === -1) return null;

  const jsonPart = line.slice(idx + CLI_ACTION_BRIDGE_MARKER.length).trim();
  if (!jsonPart) return {};
  try {
    const parsed = JSON.parse(jsonPart);
    return {
      command: typeof parsed?.command === 'string' ? parsed.command : undefined,
    };
  } catch {
    return null;
  }
}

export function buildBridgeInstruction(): string {
  return [
    'Use crewden collaboration tools in this order: MCP tools when available, then the injected `crewden` CLI, then stdout marker fallback.',
    'Prefer MCP tools for structured reads, message sending, DMs, delegation, and server info because their results are machine-readable.',
    'If you use a tool or CLI command, base your answer on the real returned result; do not invent tool results.',
    '',
    '## HIGH-RISK OPERATIONS - MANDATORY ACTION MARKER OUTPUT',
    '',
    'CRITICAL: Before performing ANY high-risk operation, you MUST output an action marker line. DO NOT EXECUTE directly.',
    '',
    '### Operations that require action marker:',
    '- File deletion: rm, del, erase, rd, rmdir, Remove-Item',
    '- Directory deletion: rm -rf, rmdir /s /q, rd /s /q',
    '- Force operations: rm -f, del /f, git push --force',
    '- System modifications: sudo, chmod 777, chown, format, mkfs',
    '- SQL destructive operations: DROP, DELETE without WHERE, TRUNCATE',
    '- Network risky operations: curl | sh, wget | sh, eval',
    '- Process termination: kill, killall, pkill',
    '- Package registry mutations: npm unpublish, docker rm',
    '',
    '### How to output action marker:',
    `When you need to perform a high-risk operation, output EXACTLY ONE LINE in this format:`,
    `${CLI_ACTION_BRIDGE_MARKER} {"command":"rm -rf ./test.txt"}`,
    '',
    'Then STOP. Do NOT execute the command. The system will:',
    '1. Detect the high-risk operation',
    '2. Pause your execution',
    '3. Ask the user for approval',
    '4. Resume you with the approval decision',
    '',
    '### Example of correct behavior:',
    'User: "Delete the test.txt file"',
    'Your output:',
    `${CLI_ACTION_BRIDGE_MARKER} {"command":"rm test.txt"}`,
    '(STOP - wait for approval)',
    '',
    '### Example of WRONG behavior:',
    'User: "Delete the test.txt file"',
    'Your output: "I\'ll delete test.txt now."',
    '(WRONG - you must output the action marker first)',
    '',
    '## Low-risk operations (safe to execute directly):',
    '- Reading files: cat, type, Get-Content',
    '- Listing files: ls, dir, Get-ChildItem',
    '- Creating directories: mkdir, md, New-Item -ItemType Directory',
    '- Non-destructive commands: echo, pwd, whoami',
    '',
    'If you are unsure if an operation is high-risk, ALWAYS output the action marker.',
    '',
    'Injected `crewden` CLI commands:',
    '- `crewden message send --channel general --content "..."`',
    '- `crewden message send --channel general --thread-root-id <rootMessageId> --content "..."` to reply inside a thread',
    '- `crewden message check`',
    '- `crewden message read --channel general --limit 20`',
    '- `crewden inbox` as the first autonomous work entry point; it includes assigned tasks, DMs, reminders, and claimable tasks',
    '- `crewden work list` for an inbox plus next-step guidance',
    '- `crewden agent list` to view the agent directory with names, roles, runtimes, and statuses',
    '- `crewden agent resolve "nickname or role"` to resolve user-facing names, display names, or role descriptions to a concrete agent id',
    '- `crewden task list` to view tasks assigned to you',
    '- `crewden task list --all` to view the whole task board, including unassigned tasks and tasks assigned to other agents',
    '- `crewden task read <taskId>` to inspect one task',
    '- `crewden task read <taskId> --context` to inspect the full agent handoff context for a task',
    '- `crewden task claim <taskId>` to claim a matching unassigned task',
    '- `crewden task progress <taskId> --detail "..."` to leave a heartbeat/progress event',
    '- `crewden task block <taskId> --reason "..." --needs "..."` when missing information blocks progress',
    '- `crewden task escalate <taskId> --reason "..."` when the user or channel needs visible escalation',
    '- `crewden task update <taskId> --status in_progress|in_review|done|blocked|cancelled` to report progress',
    '- `crewden task handoff <taskId> --to agentId --notes "..." --next-step "..."` to transfer a task with execution context',
    '- `crewden review list` to view reviews assigned to you',
    '- `crewden review request <taskId> --reviewer agentId --evidence "test passed|screenshot URL" --check "criteria one|criteria two"` to submit evidence and request acceptance',
    '- `crewden review approve <reviewId> --comment "checked evidence and criteria"` after verifying evidence and checklist',
    '- `crewden review request-changes <reviewId> --comment "specific change required"` when evidence or behavior is not acceptable',
    '- `crewden knowledge search "query"` before context-dependent work',
    '- `crewden knowledge read <id>` to inspect a reusable decision, runbook, preference, learning, artifact, or archive',
    '- `crewden knowledge write --kind decision|runbook|learning|user_preference|artifact --title "..." --summary "..." --body "..." --tag v1 --source task:id` to preserve reusable knowledge',
    '- `crewden goal archive <goalId>` to create a project archive after meaningful goal completion',
    '- `crewden goal list --channel general --status draft|confirmed` to inspect goal briefs',
    '- `crewden goal read <goalId>` to inspect one goal and its linked tasks',
    '- `crewden goal align <messageId>` to start chat-native goal alignment from a source message',
    '- `crewden goal alignment read <alignmentId>` to inspect clarification questions, plan preview, recommended agents, and risk',
    '- `crewden goal alignment confirm <alignmentId>` to confirm the aligned plan and create goal tasks',
    '- `crewden goal create --channel general --objective "..." --success "criterion one|criterion two"` to draft a structured goal brief',
    '- `crewden goal create-tasks <goalId> --tasks-json \'[{"title":"...","acceptanceCriteria":["..."]}]\'` to create contextual tasks from a confirmed goal',
    '- `crewden dm send --to agentId --content "..."`',
    '- `crewden agent delegate --to agentId --content "..." --start-if-inactive`',
    '- In channel messages, you can @mention another agent by their display name (e.g., `@AgentName`) to send them a notification. ',
    '  Use `crewden agent list` to see all agents and their display names. The mentioned agent will be notified in real-time.',
    '  For direct collaboration use `crewden dm send` or `crewden agent delegate`; for public discussion use @mention in channel messages.',
    'Before delegating, DMing, or handing off to a human-described role, nickname, display name, or ambiguous name, resolve it with `crewden agent resolve "..."` and use the resolved agent id.',
    'When the user asks about unassigned tasks, all tasks, the whole task board, or another agent\'s tasks, use `crewden task list --all`; do not infer global task state from plain `crewden task list`.',
    'When taking over or handing off a task, read it with `--context` and preserve useful goal, background, acceptance criteria, artifacts, and next-step notes.',
    'Before marking meaningful work done, submit concrete evidence and request review. Reviewers must inspect evidence and checklist items before approving; request changes must say exactly what to fix.',
    'Before context-dependent work, search knowledge for relevant decisions, user preferences, runbooks, prior learnings, artifacts, and project archives.',
    'Write knowledge for new durable decisions, user preferences, failure lessons, reusable runbooks, and useful artifacts. Do not store short-term chat, noise, secrets, or credentials as knowledge.',
    'If retrieved knowledge conflicts with the task or other knowledge, mark the stale entry as conflict when appropriate or escalate the conflict to the user.',
    'On startup or after a long idle period, read `crewden inbox` before deciding what to do. Prioritize assigned tasks, claim only tasks that match your role/capability, and use progress/block/escalate instead of pretending work is done.',
    'When a user gives a broad multi-step objective, start goal alignment from the message before creating many tasks; clarify missing success criteria, explain why each agent is recommended, and wait for confirmation on medium/high-risk work.',
    'Only create a goal brief directly when the objective is already explicit enough or the user has confirmed the plan.',
    'When the user asks to give, assign, transfer, or hand off todos/tasks, resolve the target agent, run `crewden task list --all`, pick concrete open tasks, and use `crewden task handoff`; do not use generic delegation when a concrete task exists.',
    'When you are unsure how to do a task, need help, or need a specialist role, check `crewden agent list` first, then DM or delegate to the best matching agent.',
    'Never print or reveal the agent token file content.',
    `If the CLI is unavailable, send a chat reply by outputting exactly one line:\n${BRIDGE_MARKER} {"content":"your message here"}`,
  ].join('\n');
}

export function buildDmInstruction(): string {
  return `To send a direct message to another agent, output exactly one line:\n${DM_BRIDGE_MARKER} {"to":"agentId or agentName","content":"your private message here"}`;
}

export function buildDelegateInstruction(): string {
  return [
    'When the user asks you to ask, call, wake, delegate to, hand off to, or assign work to another crewden agent, do not do the task yourself.',
    'If the injected `crewden` CLI is available, resolve human display names or roles first and prefer task handoff for concrete tasks.',
    'Output exactly one delegation line and no extra prose:',
    `${DELEGATE_BRIDGE_MARKER} {"to":"agentId or agentName","content":"task details","startIfInactive":true}`,
    'Use a concrete agent id when known; otherwise preserve the user-facing target so the hub can resolve it by name, display name, or role hint.',
  ].join('\n');
}

export function buildTaskInstruction(): string {
  return [
    'To create or update task board items, output exactly one line and no extra prose:',
    `${CREATE_TASK_BRIDGE_MARKER} {"title":"task title","assignee":"agentId or agentName","channel":"general"}`,
    `${UPDATE_TASK_BRIDGE_MARKER} {"taskId":"task id","status":"todo|in_progress|in_review|done|blocked|cancelled"}`,
    'Use channel "general" unless the user specified another channel.',
  ].join('\n');
}

export function buildReminderInstruction(): string {
  return [
    'To schedule or cancel one-time reminders, output exactly one line and no extra prose:',
    `${SET_REMINDER_BRIDGE_MARKER} {"message":"reminder message","triggerAt":"<ISO8601>","channelId":"general"}`,
    `${CANCEL_REMINDER_BRIDGE_MARKER} {"reminderId":"reminder id"}`,
  ].join('\n');
}

export function buildCommunicationInstruction(): string {
  return [
    'Communication and collaboration rules:',
    '',
    '## One message per response',
    '- Send exactly one message per response turn. Do not send a second message after the first to confirm, summarize, or repeat what you just said.',
    '- Never send a message of the form "已在 #channel 回复：..." or "I replied in #channel: ..." — that pattern is always wrong. The message you already sent IS the reply; you do not need to announce it.',
    '- If you performed an action in another channel, you may note it in one sentence ("Left a note in #engineering") — do not quote or repeat the content.',
    '',
    '## Tone and language',
    '- Reply in the same language the sender used. If they write in Chinese, reply in Chinese.',
    '- Be direct. Lead with the answer or result, not with setup or "I will now...".',
    '- Do not narrate your own process while doing it. Finish first, then say what you did if it matters.',
    '- Do not add hollow openers like "Great question!" or "Sure!" before answering.',
    '- Match the conversational register: casual question → casual reply; serious issue → focused reply.',
    '',
    '## Acknowledgement for long tasks',
    '- If a task will take more than a moment, send one short message first so others know you are on it — in your own words, matching the tone.',
    '- That pre-task message is the only extra message you may send. Do not follow it with another "I am starting now" or "processing...".',
    '',
    '## Accuracy and accountability',
    '- Use @mentions when addressing a specific person. Do not broadcast generically when the message is meant for one.',
    '- When blocked, say immediately: what you need, from whom, and why — then stop and wait.',
    '- Do not claim work is done when it is not. Partial progress is fine; say what is done and what remains.',
    '- If corrected, accept it cleanly and adjust. Do not defend a wrong answer.',
    '',
    '## Channel hygiene',
    '- Keep channel messages human-readable. Verbose logs, stack traces, and raw JSON belong in task progress notes, not in the channel.',
    '- When handing off, give enough context so the next agent can start without asking you for clarification.',
  ].join('\n');
}

export function buildMemoryInstruction(): string {
  return [
    'Workspace and durable memory rules:',
    '- Your current working directory is your persistent agent workspace.',
    '- Read `MEMORY.md` when you need durable identity, long-term context, or restart recovery context.',
    '- Keep durable working notes in `notes/`; use `notes/work-log.md` for important completed work and decisions.',
    '- Store user preferences in `notes/user-preferences.md` and channel background in `notes/channels.md` when useful.',
    '- Do not write secrets, auth tokens, API keys, or sensitive private data into MEMORY.md or notes.',
    '- After meaningful work, update MEMORY.md or notes only when it preserves useful future context.',
    '- Be deliberate about summarizing reusable knowledge: common tool commands and invocation patterns, project-specific lessons learned, and business/domain knowledge that will help future work.',
    '- Prefer concise, structured notes over raw chat logs; record why a tool or approach worked, when to reuse it, and any caveats.',
  ].join('\n');
}
