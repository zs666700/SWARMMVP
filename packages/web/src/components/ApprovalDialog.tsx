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

  // Parse the reason field to extract operation details
  const reasonText = approval.reason || '此操作需要您确认后才能执行。';
  const lines = reasonText.split('\n').filter(Boolean);

  // Extract command/path info from reason
  const getDetailLines = () => {
    return lines.map((line, idx) => {
      const isConsequence = line.includes('后果:');
      return { text: line, isConsequence, key: `${idx}` };
    });
  };

  const detailLines = getDetailLines();

  return (
    <div className="approval-dialog-overlay">
      <div
        className="approval-dialog"
        style={{
          background: colors.bg,
          borderColor: colors.border,
        }}
      >
        {/* Header */}
        <div className="approval-dialog-header">
          <div className="approval-dialog-title-row">
            <span className="approval-dialog-icon">⚠️</span>
            <span className="approval-dialog-title">高危操作需要确认</span>
            <span
              className="approval-dialog-risk-badge"
              style={{ background: colors.badge, color: colors.text }}
            >
              {riskLabel}
            </span>
          </div>
          <button
            type="button"
            className="approval-dialog-collapse-btn"
            onClick={onCollapse}
            title="最小化"
          >
            ⌃
          </button>
        </div>

        {/* Body */}
        <div className="approval-dialog-body">
          {/* Warning box */}
          <div
            className="approval-dialog-warning"
            style={{ borderColor: colors.border }}
          >
            <div className="approval-dialog-warning-header">
              <span style={{ color: colors.border }}>⚠️</span>
              <span style={{ color: colors.border, fontWeight: 700 }}>
                {lines[0] || '高危操作警告'}
              </span>
            </div>
            <div className="approval-dialog-warning-content">
              {detailLines.slice(1).map((line) => (
                <div
                  key={line.key}
                  className={line.isConsequence ? 'approval-dialog-consequence' : ''}
                >
                  {line.text}
                </div>
              ))}
            </div>
          </div>

          {/* Important notice */}
          <div className="approval-dialog-notice">
            <span>⚠️ 重要提示：</span>
            <span>
              在点击「同意并执行」之前，请仔细确认您了解此操作的全部风险。此操作一旦执行，可能无法撤销！
            </span>
          </div>

          {/* Meta info */}
          <div className="approval-dialog-meta">
            {approval.agentId ? (
              <span>智能体: {resolveAgentName(approval.agentId, agents)}</span>
            ) : null}
            <span>
              请求时间: {new Date(approval.createdAt).toLocaleString('zh-CN')}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="approval-dialog-footer">
          <button
            type="button"
            className="approval-dialog-btn approval-dialog-btn-reject"
            onClick={handleReject}
          >
            <span>✗</span>
            <span>拒绝</span>
          </button>
          <button
            type="button"
            className="approval-dialog-btn approval-dialog-btn-approve"
            onClick={handleApprove}
          >
            <span>✓</span>
            <span>同意并执行</span>
          </button>
        </div>
      </div>

      <style>{`
        .approval-dialog-overlay {
          position: fixed;
          bottom: 140px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 100;
          animation: approval-dialog-enter 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes approval-dialog-enter {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0) scale(1);
          }
        }

        .approval-dialog {
          width: 420px;
          max-width: calc(100vw - 32px);
          background: #fff;
          border: 3px solid #000;
          box-shadow: 8px 8px 0 #000;
          font-family: 'Courier New', monospace;
          position: relative;
          overflow: hidden;
        }

        .approval-dialog::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(90deg, #ff3b30, #ff9500, #ffd700);
          animation: approval-dialog-header-shimmer 2s linear infinite;
        }

        @keyframes approval-dialog-header-shimmer {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        .approval-dialog-header {
          padding: 14px 16px 10px;
          border-bottom: 2px solid #000;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .approval-dialog-title-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .approval-dialog-icon {
          font-size: 24px;
          animation: approval-dialog-icon-bounce 0.6s ease-in-out infinite;
        }

        @keyframes approval-dialog-icon-bounce {
          0%, 100% { transform: scale(1) rotate(0deg); }
          25% { transform: scale(1.1) rotate(-3deg); }
          75% { transform: scale(1.1) rotate(3deg); }
        }

        .approval-dialog-title {
          font-size: 15px;
          font-weight: 700;
          color: #000;
          letter-spacing: 0.5px;
        }

        .approval-dialog-risk-badge {
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 700;
          border: 2px solid #000;
          letter-spacing: 0.5px;
        }

        .approval-dialog-collapse-btn {
          position: absolute;
          top: 10px;
          right: 12px;
          background: transparent;
          border: 2px solid #000;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          color: #666;
          width: 28px;
          height: 28px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.1s;
        }

        .approval-dialog-collapse-btn:hover {
          background: #f0f0f0;
          color: #000;
        }

        .approval-dialog-body {
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .approval-dialog-warning {
          background: #fff;
          border: 2px solid #000;
          padding: 12px 14px;
        }

        .approval-dialog-warning-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
          font-size: 13px;
        }

        .approval-dialog-warning-content {
          font-size: 13px;
          color: #333;
          line-height: 1.6;
          white-space: pre-wrap;
          word-break: break-all;
        }

        .approval-dialog-consequence {
          color: #cc0000;
          font-weight: 600;
          margin-top: 6px;
        }

        .approval-dialog-notice {
          background: #fffbe6;
          border: 2px solid #ffd700;
          padding: 10px 12px;
          font-size: 11px;
          color: #664d00;
          line-height: 1.5;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .approval-dialog-notice span:first-child {
          font-weight: 700;
          color: #b35a00;
        }

        .approval-dialog-meta {
          display: flex;
          gap: 16px;
          font-size: 10px;
          color: #888;
          flex-wrap: wrap;
        }

        .approval-dialog-footer {
          padding: 12px 16px 14px;
          border-top: 2px solid #000;
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }

        .approval-dialog-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 10px 20px;
          font-family: 'Courier New', monospace;
          font-size: 13px;
          font-weight: 700;
          border: 3px solid #000;
          cursor: pointer;
          box-shadow: 4px 4px 0 #000;
          transition: all 0.1s;
          letter-spacing: 0.5px;
        }

        .approval-dialog-btn:hover {
          transform: translate(-1px, -1px);
          box-shadow: 5px 5px 0 #000;
        }

        .approval-dialog-btn:active {
          transform: translate(2px, 2px);
          box-shadow: none;
        }

        .approval-dialog-btn-approve {
          background: #34c759;
          color: #fff;
        }

        .approval-dialog-btn-approve:hover {
          background: #2db84d;
        }

        .approval-dialog-btn-reject {
          background: #ff3b30;
          color: #fff;
        }

        .approval-dialog-btn-reject:hover {
          background: #e62e25;
        }

        @media (max-width: 480px) {
          .approval-dialog-overlay {
            bottom: 120px;
            left: 16px;
            right: 16px;
            transform: none;
          }

          .approval-dialog {
            width: 100%;
          }

          .approval-dialog-footer {
            flex-direction: column-reverse;
          }

          .approval-dialog-btn {
            width: 100%;
            justify-content: center;
          }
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
      <span className="approval-collapsed-text">
        {count} 个高危操作待审批
      </span>
      <span className="approval-collapsed-hint">[ 点击处理 ]</span>

      <style>{`
        .approval-collapsed-bar {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 16px;
          font-family: 'Courier New', monospace;
          cursor: pointer;
          animation: approval-collapsed-pulse 1.5s ease-in-out infinite;
        }

        @keyframes approval-collapsed-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.8; }
        }

        .approval-collapsed-icon {
          font-size: 18px;
        }

        .approval-collapsed-text {
          font-size: 12px;
          font-weight: 700;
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