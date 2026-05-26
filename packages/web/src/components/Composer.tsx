import { useState, useRef } from 'react';
import type { Agent, ApprovalRecord } from '../api.js';
import { t, useLocale } from '../i18n.js';

type Props = {
  agents: Agent[];
  channelName?: string;
  content?: string;
  onChange?: (content: string) => void;
  onSend: (content: string, agentId?: string) => void | Promise<void>;
  approvals?: ApprovalRecord[];
  onApprove?: (id: string) => Promise<void>;
  onReject?: (id: string) => Promise<void>;
  approvalsCollapsed?: boolean;
  onToggleApprovals?: () => void;
};

const RISK_COLORS = {
  high: { bg: '#FEF2F2', border: '#EF4444', badge: '#EF4444', text: '#fff', ring: 'rgba(239, 68, 68, 0.2)' },
  medium: { bg: '#FFFBEB', border: '#F59E0B', badge: '#F59E0B', text: '#fff', ring: 'rgba(245, 158, 11, 0.2)' },
  low: { bg: '#F0FDF4', border: '#10B981', badge: '#10B981', text: '#fff', ring: 'rgba(16, 185, 129, 0.2)' },
};

const RISK_LABELS = { high: '高风险', medium: '中风险', low: '低风险' };

function resolveAgentName(agentId: string, agents: Agent[]): string {
  const agent = agents.find((a) => a.id === agentId);
  return agent?.displayName ?? agent?.name ?? agentId;
}

export function Composer({ agents, channelName, content, onChange, onSend, approvals = [], onApprove, onReject, approvalsCollapsed = false, onToggleApprovals }: Props) {
  const { locale } = useLocale();
  const [internalContent, setInternalContent] = useState('');
  const [selectedAgent, setSelectedAgent] = useState('');
  const [pressing, setPressing] = useState(false);
  const [sending, setSending] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const value = content ?? internalContent;
  const updateContent = onChange ?? setInternalContent;

  const pendingApprovals = approvals.filter(a => a.status === 'pending');
  const hasPendingApprovals = pendingApprovals.length > 0;

  const highestRisk = hasPendingApprovals ? pendingApprovals.reduce((highest, a) => {
    const levels: Record<string, number> = { low: 1, medium: 2, high: 3 };
    const current = levels[a.riskLevel ?? ''] || 0;
    const highestLevel = levels[highest] || 0;
    return current > highestLevel ? (a.riskLevel ?? 'high') : highest;
  }, 'high') : 'high';

  const firstApproval = pendingApprovals[0];

  const renderApprovalCard = () => {
    if (!hasPendingApprovals) {
      return (
        <div className="approval-card approval-card-empty">
          <div className="approval-card-empty-content">
            <span className="approval-card-dot"></span>
            <span className="approval-card-text-group">
              <span className="approval-card-en">NO APPROVALS YET</span>
              <span className="approval-card-cn">暂无待审批</span>
            </span>
          </div>
          <style>{`
            .approval-card {
              width: 100%;
              background: #fafafa;
              border: 1px solid #e5e5e5;
              border-radius: 6px;
              font-family: 'Courier New', monospace;
              margin-bottom: 6px;
              transition: all 0.2s ease;
            }
            .approval-card-empty {
              background: #fafafa;
            }
            .approval-card-empty-content {
              padding: 6px 10px;
              display: flex;
              align-items: center;
              gap: 6px;
            }
            .approval-card-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background: #d4d4d4;
              flex-shrink: 0;
            }
            .approval-card-text-group {
              display: flex;
              align-items: baseline;
              gap: 4px;
            }
            .approval-card-en {
              font-size: 10px;
              color: #a3a3a3;
              font-weight: 600;
              letter-spacing: 0.5px;
            }
            .approval-card-cn {
              font-size: 9px;
              color: #d4d4d4;
              font-weight: 500;
            }
          `}</style>
        </div>
      );
    }

    if (approvalsCollapsed && firstApproval) {
      const colors = RISK_COLORS[highestRisk as keyof typeof RISK_COLORS];
      return (
        <div
          className="approval-collapsed-bar"
          onClick={onToggleApprovals}
        >
          <span className="approval-collapsed-dot" style={{ background: colors.badge }}></span>
          <span className="approval-collapsed-text-group">
            <span className="approval-collapsed-title">APPROVAL CARDS</span>
            <span className="approval-collapsed-cn">审批中心</span>
          </span>
          <span className="approval-collapsed-count-group">
            <span className="approval-collapsed-count">{pendingApprovals.length}</span>
            <span className="approval-collapsed-count-cn">待处理</span>
          </span>
          <style>{`
            .approval-collapsed-bar {
              width: 100%;
              display: flex;
              align-items: center;
              gap: 6px;
              padding: 6px 10px;
              background: ${colors.bg};
              border: 1px solid ${colors.border};
              border-radius: 6px;
              font-family: 'Courier New', monospace;
              cursor: pointer;
              margin-bottom: 6px;
              transition: all 0.2s ease;
              box-shadow: 0 1px 2px rgba(0,0,0,0.04);
            }
            .approval-collapsed-bar:hover {
              transform: translateY(-1px);
              box-shadow: 0 2px 6px rgba(0,0,0,0.08);
            }
            .approval-collapsed-dot {
              width: 8px;
              height: 8px;
              border-radius: 50%;
              flex-shrink: 0;
              animation: approval-pulse 2s ease-in-out infinite;
            }
            @keyframes approval-pulse {
              0%, 100% { opacity: 1; box-shadow: 0 0 0 0 ${colors.ring}; }
              50% { opacity: 0.8; box-shadow: 0 0 0 4px ${colors.ring}; }
            }
            .approval-collapsed-text-group {
              display: flex;
              align-items: baseline;
              gap: 4px;
            }
            .approval-collapsed-title {
              font-size: 10px;
              font-weight: 700;
              color: #1f2937;
              letter-spacing: 0.5px;
            }
            .approval-collapsed-cn {
              font-size: 9px;
              color: #6b7280;
              font-weight: 500;
            }
            .approval-collapsed-count-group {
              margin-left: auto;
              display: flex;
              align-items: baseline;
              gap: 3px;
              background: #fff;
              padding: 2px 6px;
              border-radius: 10px;
              border: 1px solid ${colors.border};
            }
            .approval-collapsed-count {
              font-size: 10px;
              font-weight: 700;
              color: ${colors.badge};
            }
            .approval-collapsed-count-cn {
              font-size: 8px;
              color: #9ca3af;
              font-weight: 500;
            }
          `}</style>
        </div>
      );
    }

    const risk = (firstApproval.riskLevel as keyof typeof RISK_COLORS) ?? 'high';
    const colors = RISK_COLORS[risk];
    const riskLabel = RISK_LABELS[risk];
    const reasonText = firstApproval.reason || '此操作需要您确认后才能执行。';
    const lines = reasonText.split('\n').filter(Boolean);
    const detailLines = lines.map((line, idx) => ({
      text: line,
      isConsequence: line.includes('后果:'),
      key: `${idx}`
    }));

    return (
      <div className="approval-card approval-card-active" style={{ borderLeftColor: colors.badge }}>
        <div className="approval-card-header">
          <div className="approval-card-header-left">
            <span className="approval-card-dot" style={{ background: colors.badge }}></span>
            <span className="approval-card-text-group">
              <span className="approval-card-title">APPROVAL NEEDED</span>
              <span className="approval-card-cn">需要审批</span>
            </span>
            {firstApproval.agentId ? (
              <span className="approval-card-agent">
                @{resolveAgentName(firstApproval.agentId, agents)}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            className="approval-card-collapse-btn"
            onClick={onToggleApprovals}
            title="最小化"
          >
            ↑
          </button>
        </div>

        <div className="approval-card-body">
          <div className="approval-card-message">
            <span style={{ color: colors.badge, marginRight: '4px' }}>•</span>
            <span>{lines[0] || '高危操作警告'}</span>
          </div>

          {detailLines.slice(1).length > 0 && (
            <div className="approval-card-details">
              {detailLines.slice(1).map((line) => (
                <div key={line.key} className={line.isConsequence ? 'approval-card-consequence' : ''}>
                  {line.text}
                </div>
              ))}
            </div>
          )}

          <div className="approval-card-footer-row">
            <span className="approval-card-text-group">
              <span className="approval-card-badge" style={{ background: colors.badge, color: colors.text }}>
                {riskLabel}
              </span>
            </span>
            <span className="approval-card-time">
              {new Date(firstApproval.createdAt).toLocaleString('zh-CN')}
            </span>
          </div>
        </div>

        <div className="approval-card-actions">
          <button
            type="button"
            className="approval-card-btn approval-card-btn-reject"
            onClick={() => onReject?.(firstApproval.id)}
          >
            <span className="approval-card-btn-en">Reject</span>
            <span className="approval-card-btn-cn">拒绝</span>
          </button>
          <button
            type="button"
            className="approval-card-btn approval-card-btn-approve"
            onClick={() => onApprove?.(firstApproval.id)}
          >
            <span className="approval-card-btn-en">Approve</span>
            <span className="approval-card-btn-cn">批准</span>
          </button>
        </div>

        <style>{`
          .approval-card {
            width: 100%;
            background: #fff;
            border: 1px solid #e5e5e5;
            border-left: 3px solid ${colors.badge};
            border-radius: 6px;
            font-family: 'Courier New', monospace;
            margin-bottom: 6px;
            overflow: hidden;
            box-shadow: 0 1px 2px rgba(0,0,0,0.04);
          }
          .approval-card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 6px 8px;
            background: #fafafa;
            border-bottom: 1px solid #f0f0f0;
          }
          .approval-card-header-left {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
          }
          .approval-card-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            flex-shrink: 0;
          }
          .approval-card-text-group {
            display: flex;
            align-items: baseline;
            gap: 4px;
          }
          .approval-card-title {
            font-size: 10px;
            font-weight: 700;
            color: #1f2937;
            letter-spacing: 0.5px;
          }
          .approval-card-cn {
            font-size: 8px;
            color: #9ca3af;
            font-weight: 500;
          }
          .approval-card-agent {
            font-size: 9px;
            color: #6b7280;
            background: #f3f4f6;
            padding: 2px 6px;
            border-radius: 4px;
          }
          .approval-card-collapse-btn {
            background: transparent;
            border: none;
            color: #9ca3af;
            font-size: 12px;
            cursor: pointer;
            padding: 2px 4px;
            line-height: 1;
            transition: color 0.15s;
          }
          .approval-card-collapse-btn:hover { color: #374151; }
          .approval-card-body {
            padding: 8px;
            display: flex;
            flex-direction: column;
            gap: 6px;
          }
          .approval-card-message {
            font-size: 10px;
            color: #374151;
            font-weight: 600;
            line-height: 1.4;
          }
          .approval-card-details {
            font-size: 9px;
            color: #6b7280;
            line-height: 1.5;
            background: #fafafa;
            padding: 6px 8px;
            border-radius: 4px;
            border: 1px solid #f0f0f0;
          }
          .approval-card-consequence {
            color: #dc2626;
            font-weight: 600;
            margin-top: 2px;
          }
          .approval-card-footer-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }
          .approval-card-badge {
            font-size: 9px;
            font-weight: 700;
            padding: 3px 8px;
            border-radius: 4px;
            letter-spacing: 0.5px;
          }
          .approval-card-time {
            font-size: 8px;
            color: #9ca3af;
          }
          .approval-card-actions {
            display: flex;
            gap: 6px;
            padding: 6px 8px;
            background: #fafafa;
            border-top: 1px solid #f0f0f0;
            justify-content: flex-end;
          }
          .approval-card-btn {
            font-family: 'Courier New', monospace;
            font-size: 10px;
            font-weight: 600;
            padding: 4px 10px;
            border-radius: 4px;
            cursor: pointer;
            border: 1px solid transparent;
            transition: all 0.15s;
            letter-spacing: 0.5px;
            display: flex;
            align-items: baseline;
            gap: 3px;
          }
          .approval-card-btn-en {
            font-size: 10px;
            font-weight: 600;
          }
          .approval-card-btn-cn {
            font-size: 8px;
            font-weight: 500;
            opacity: 0.9;
          }
          .approval-card-btn-approve {
            background: ${colors.badge};
            color: ${colors.text};
            border-color: ${colors.badge};
          }
          .approval-card-btn-approve:hover {
            opacity: 0.9;
            transform: translateY(-1px);
          }
          .approval-card-btn-reject {
            background: #fff;
            color: #6b7280;
            border-color: #d1d5db;
          }
          .approval-card-btn-reject:hover {
            background: #f3f4f6;
            color: #374151;
          }
        `}</style>
      </div>
    );
  };

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      // When "To Somebody" is selected, prepend @mention so the message
      // renders with the same highlight as inline @mentions.
      let finalContent = trimmed;
      if (selectedAgent) {
        const target = agents.find((a) => a.id === selectedAgent);
        if (target) {
          const label = target.displayName ?? target.name;
          const mentionPrefix = `@${label} `;
          if (!trimmed.startsWith(mentionPrefix)) {
            finalContent = `${mentionPrefix}${trimmed}`;
          }
        }
      }
      await onSend(finalContent, selectedAgent || undefined);
      if (!onChange) setInternalContent('');
      textareaRef.current?.focus();
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mentionOpen && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key) && !e.nativeEvent.isComposing) {
      const options = mentionOptions(agents);
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((index) => (index + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((index) => (index - 1 + options.length) % options.length);
      } else {
        e.preventDefault();
        insertMention(options[mentionIndex]?.label ?? 'user');
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSend();
    }
  };

  const insertMention = (label: string) => {
    const textarea = textareaRef.current;
    const cursor = textarea?.selectionStart ?? value.length;
    const before = value.slice(0, cursor).replace(/@[\p{L}\p{N}_-]*$/u, '');
    const after = value.slice(cursor);
    const next = `${before}@${label} ${after}`;
    updateContent(next);
    setMentionOpen(false);
    requestAnimationFrame(() => {
      textarea?.focus();
      const pos = `${before}@${label} `.length;
      textarea?.setSelectionRange(pos, pos);
    });
  };

  const runningAgents = agents.filter((a) => ['running', 'idle', 'working'].includes(a.status));
  const canSend = value.trim().length > 0 && !sending;

  return (
    <div className="composer-shell" style={{
      padding: '10px 16px 14px',
      background: '#fff',
      borderTop: '2px solid #000',
      fontFamily: "'Courier New', monospace",
      flexShrink: 0,
    }}>
      {/* Approval Cards */}
      {renderApprovalCard()}

      {/* Agent selector */}
      {runningAgents.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
          fontSize: 11,
          fontWeight: 700,
        }}>
          <span style={{ color: '#888', letterSpacing: '0.5px' }}>TO:<span className="composer-cn">{locale === 'en' ? '（发送给）' : ''}</span></span>
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            style={{
              fontFamily: "'Courier New', monospace",
              fontSize: 11,
              fontWeight: 700,
              border: '2px solid #000',
              borderRadius: 0,
              background: selectedAgent ? '#FFD700' : '#f5f5f5',
              color: '#000',
              padding: '2px 6px',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="">[ BROADCAST ]{locale === 'en' ? '（广播）' : ''}</option>
            {runningAgents.map((a) => (
              <option key={a.id} value={a.id}>@{a.displayName ?? a.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Input row */}
      <div className="composer-input-row" style={{ display: 'flex', gap: 8, alignItems: 'flex-end', position: 'relative' }}>
        {mentionOpen ? (
          <div className="mention-menu" style={{
            position: 'absolute',
            left: 0,
            bottom: '100%',
            marginBottom: 6,
            minWidth: 220,
            border: '1.5px solid #111',
            background: '#fff',
            boxShadow: '2px 2px 0 #111',
            zIndex: 5,
          }}>
            {mentionOptions(agents).map((option, index) => (
              <button
                key={`${option.type}:${option.id}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  insertMention(option.label);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  width: '100%',
                  border: 'none',
                  background: index === mentionIndex ? '#FFD700' : '#fff',
                  padding: '6px 8px',
                  textAlign: 'left',
                  fontFamily: "'Courier New', monospace",
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span style={{
                  display: 'inline-block',
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: option.online ? '#22c55e' : '#d1d5db',
                  flexShrink: 0,
                }} />
                @{option.label}
              </button>
            ))}
          </div>
        ) : null}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => {
            updateContent(e.target.value);
            const cursor = e.currentTarget.selectionStart;
            setMentionOpen(/@[\p{L}\p{N}_-]*$/u.test(e.target.value.slice(0, cursor)));
            setMentionIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('composer.placeholder').replace('{channel}', channelName ?? 'channel')}
          rows={2}
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: "'Courier New', monospace",
            fontSize: 13,
            border: '2px solid #000',
            borderRadius: 0,
            padding: '8px 10px',
            resize: 'none',
            outline: 'none',
            background: '#fff',
            color: '#000',
            lineHeight: 1.5,
          }}
          onFocus={(e) => { e.currentTarget.style.outline = '2px solid #FF4D8D'; e.currentTarget.style.outlineOffset = '-2px'; }}
          onBlur={(e) => { e.currentTarget.style.outline = 'none'; }}
        />
        <button
          onClick={() => void handleSend()}
          onMouseDown={() => setPressing(true)}
          onMouseUp={() => setPressing(false)}
          onMouseLeave={() => setPressing(false)}
          disabled={!canSend}
          style={{
            fontFamily: "'Courier New', monospace",
            fontWeight: 700,
            fontSize: 13,
            border: '2px solid #000',
            borderRadius: 0,
            padding: '8px 18px',
            cursor: canSend ? 'pointer' : 'not-allowed',
            background: canSend ? '#FF4D8D' : '#eee',
            color: canSend ? '#fff' : '#aaa',
            boxShadow: canSend && !pressing ? '3px 3px 0 #000' : 'none',
            transform: pressing && canSend ? 'translate(2px, 2px)' : 'none',
            transition: 'box-shadow 0.05s, transform 0.05s',
            letterSpacing: '0.5px',
            alignSelf: 'stretch',
          }}
        >
          {t('composer.send')} ▶
        </button>
      </div>
    </div>
  );
}

const ONLINE_STATUSES = new Set(['running', 'idle', 'working']);

function mentionOptions(agents: Agent[]): Array<{ type: 'agent' | 'user'; id: string; label: string; online: boolean }> {
  return [
    { type: 'user', id: 'user', label: 'user', online: true },
    ...agents.map((agent) => ({
      type: 'agent' as const,
      id: agent.id,
      label: agent.displayName ?? agent.name,
      online: ONLINE_STATUSES.has(agent.status),
    })),
  ];
}
