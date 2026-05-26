import type { ApprovalRecord, Agent } from '../api.js';

type Props = {
  approval: ApprovalRecord;
  agents: Agent[];
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  onCollapse: () => void;
};

const RISK_COLORS = {
  high: { bg: '#FFF5F5', border: '#FF3B30', badge: '#FF3B30', text: '#fff' },
  medium: { bg: '#FFFBF0', border: '#FF9500', badge: '#FF9500', text: '#fff' },
  low: { bg: '#F0FFF5', border: '#34C759', badge: '#34C759', text: '#000' },
};

const RISK_LABELS = { high: '高风险', medium: '中风险', low: '低风险' };

function resolveAgentName(agentId: string, agents: Agent[]): string {
  const agent = agents.find((a) => a.id === agentId);
  return agent?.displayName ?? agent?.name ?? agentId;
}

export function ApprovalDialog({ approval, agents, onApprove, onReject, onCollapse }: Props) {
  const risk = (approval.riskLevel as keyof typeof RISK_COLORS) ?? 'high';
  const colors = RISK_COLORS[risk];
  const riskLabel = RISK_LABELS[risk];

  const handleApprove = async () => {
    await onApprove(approval.id);
  };

  const handleReject = async () => {
    await onReject(approval.id);
  };

  const reasonText = approval.reason || '此操作需要您确认后才能执行。';
  const lines = reasonText.split('\n').filter(Boolean);

  const getDetailLines = () => {
    return lines.map((line, idx) => {
      const isConsequence = line.includes('后果:');
      return { text: line, isConsequence, key: `${idx}` };
    });
  };

  const detailLines = getDetailLines();

  return (
    <div className="approval-card">
      {/* Header */}
      <div className="approval-card-header">
        <span className="approval-card-title">APPROVAL CARDS</span>
        <span className="approval-card-subtitle">approve / reject pending work</span>
        <button
          type="button"
          className="approval-card-collapse-btn"
          onClick={onCollapse}
          title="最小化"
        >
          [ - ]
        </button>
      </div>

      {/* Body */}
      <div className="approval-card-body">
        {/* Warning box */}
        <div
          className="approval-card-warning"
          style={{ borderColor: colors.border }}
        >
          <div className="approval-card-warning-header">
            <span style={{ color: colors.border }}>⚠️</span>
            <span style={{ color: colors.border, fontWeight: 700 }}>
              {lines[0] || '高危操作警告'}
            </span>
          </div>
          <div className="approval-card-warning-content">
            {detailLines.slice(1).map((line) => (
              <div
                key={line.key}
                className={line.isConsequence ? 'approval-card-consequence' : ''}
              >
                {line.text}
              </div>
            ))}
          </div>
        </div>

        {/* Risk badge */}
        <div className="approval-card-risk-badge" style={{ background: colors.badge, color: colors.text }}>
          {riskLabel}
        </div>

        {/* Meta info */}
        <div className="approval-card-meta">
          {approval.agentId ? (
            <span>智能体: {resolveAgentName(approval.agentId, agents)}</span>
          ) : null}
          <span>
            请求时间: {new Date(approval.createdAt).toLocaleString('zh-CN')}
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="approval-card-footer">
        <button
          type="button"
          className="approval-card-btn approval-card-btn-reject"
          onClick={handleReject}
        >
          ✗ REJECT
        </button>
        <button
          type="button"
          className="approval-card-btn approval-card-btn-approve"
          onClick={handleApprove}
        >
          ✓ APPROVE
        </button>
      </div>

      <style>{`
        .approval-card {
          width: 100%;
          max-width: 600px;
          margin: 0 auto 12px;
          background: #fff;
          border: 3px solid #000;
          box-shadow: 6px 6px 0 #000;
          font-family: 'Courier New', monospace;
          position: relative;
          overflow: hidden;
        }

        .approval-card-header {
          background: #000;
          padding: 10px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .approval-card-title {
          font-size: 14px;
          font-weight: 700;
          color: #FFD700;
          letter-spacing: 1px;
        }

        .approval-card-subtitle {
          font-size: 11px;
          color: #888;
        }

        .approval-card-collapse-btn {
          background: transparent;
          border: 2px solid #444;
          color: #888;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
          padding: 2px 6px;
          transition: all 0.1s;
        }

        .approval-card-collapse-btn:hover {
          background: #333;
          color: #fff;
        }

        .approval-card-body {
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .approval-card-warning {
          background: #fff;
          border: 2px solid #000;
          padding: 12px;
        }

        .approval-card-warning-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
          font-size: 13px;
        }

        .approval-card-warning-content {
          font-size: 12px;
          color: #333;
          line-height: 1.6;
          white-space: pre-wrap;
          word-break: break-all;
        }

        .approval-card-consequence {
          color: #cc0000;
          font-weight: 600;
          margin-top: 6px;
        }

        .approval-card-risk-badge {
          align-self: flex-start;
          padding: 4px 12px;
          font-size: 11px;
          font-weight: 700;
          border: 2px solid #000;
          letter-spacing: 0.5px;
        }

        .approval-card-meta {
          display: flex;
          gap: 16px;
          font-size: 10px;
          color: #666;
          flex-wrap: wrap;
        }

        .approval-card-footer {
          padding: 10px 14px;
          background: #f8f8f8;
          border-top: 2px solid #000;
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }

        .approval-card-btn {
          padding: 8px 16px;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          font-weight: 700;
          border: 3px solid #000;
          cursor: pointer;
          box-shadow: 3px 3px 0 #000;
          transition: all 0.1s;
          letter-spacing: 0.5px;
        }

        .approval-card-btn:hover {
          transform: translate(-1px, -1px);
          box-shadow: 4px 4px 0 #000;
        }

        .approval-card-btn:active {
          transform: translate(1px, 1px);
          box-shadow: none;
        }

        .approval-card-btn-approve {
          background: #34c759;
          color: #fff;
        }

        .approval-card-btn-reject {
          background: #ff3b30;
          color: #fff;
        }
      `}</style>
    </div>
  );
}

export function ApprovalCollapsedBar({
  count,
  riskLevel,
  onExpand,
}: {
  count: number;
  riskLevel: string;
  onExpand: () => void;
}) {
  const risk = (riskLevel as keyof typeof RISK_COLORS) ?? 'high';
  const colors = RISK_COLORS[risk];

  return (
    <div
      className="approval-collapsed-bar"
      onClick={onExpand}
      style={{ background: colors.badge }}
    >
      <span className="approval-collapsed-icon">⚠️</span>
      <span className="approval-collapsed-title">APPROVAL CARDS</span>
      <span className="approval-collapsed-text">
        {count} pending approval{count > 1 ? 's' : ''}
      </span>
      <span className="approval-collapsed-hint">[ CLICK TO EXPAND ]</span>

      <style>{`
        .approval-collapsed-bar {
          width: 100%;
          max-width: 600px;
          margin: 0 auto 12px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 16px;
          font-family: 'Courier New', monospace;
          cursor: pointer;
          border: 3px solid #000;
          box-shadow: 4px 4px 0 #000;
          animation: approval-collapsed-pulse 1.5s ease-in-out infinite;
        }

        @keyframes approval-collapsed-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.85; }
        }

        .approval-collapsed-icon {
          font-size: 16px;
        }

        .approval-collapsed-title {
          font-size: 12px;
          font-weight: 700;
          color: #fff;
          letter-spacing: 1px;
        }

        .approval-collapsed-text {
          font-size: 11px;
          color: #fff;
        }

        .approval-collapsed-hint {
          margin-left: auto;
          font-size: 10px;
          color: #fff;
          opacity: 0.8;
        }
      `}</style>
    </div>
  );
}