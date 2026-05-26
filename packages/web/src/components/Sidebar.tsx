import { useState } from 'react';
import type { Channel, Agent, AgentActivity, Machine, VersionInfo } from '../api.js';
import { PresenceAvatar, presenceLabel } from './PresenceAvatar.js';
import { t, useLocale } from '../i18n.js';

type Props = {
  channels: Channel[];
  agents: Agent[];
  activitiesByAgent?: Record<string, AgentActivity[]>;
  machines: Machine[];
  selectedView: 'channel' | 'tasks' | 'knowledge';
  selectedChannel: string;
  selectedAgentId?: string;
  webVersion: VersionInfo;
  hubVersion?: VersionInfo;
  taskCount: number;
  onSelectTasks: () => void;
  onSelectKnowledge: () => void;
  onOpenSearch: () => void;
  onSelectChannel: (id: string) => void;
  onCreateChannel: (name: string) => Promise<void>;
  onDeleteChannel: (id: string, name?: string) => Promise<void>;
  onSelectAgent: (id: string) => void;
  onOpenAgents: () => void;
  className?: string;
  onNavigate?: () => void;
  onSignOut?: () => void;
};

const S = {
  sidebar: {
    width: 240,
    background: '#FFD700',
    borderRight: '2px solid #000',
    display: 'flex',
    flexDirection: 'column' as const,
    flexShrink: 0,
    overflowY: 'auto' as const,
    fontFamily: "'Courier New', monospace",
  },
  workspaceName: {
    padding: '14px 14px 12px',
    fontWeight: 700,
    fontSize: 16,
    borderBottom: '2px solid #000',
    letterSpacing: 0,
    background: '#FFD700',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeader: {
    padding: '12px 14px 4px',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.8px',
    textTransform: 'uppercase' as const,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
};

export function Sidebar({ channels, agents, activitiesByAgent = {}, machines, selectedView, selectedChannel, selectedAgentId, webVersion, hubVersion, taskCount, onSelectTasks, onSelectKnowledge, onOpenSearch, onSelectChannel, onCreateChannel, onDeleteChannel, onSelectAgent, onOpenAgents, className, onNavigate, onSignOut }: Props) {
  const { locale, toggle: toggleLocale } = useLocale();
  const [creating, setCreating] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelError, setChannelError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const submitChannel = async () => {
    const name = channelName.trim();
    if (!name) return;
    setChannelError('');
    try {
      await onCreateChannel(name);
      setChannelName('');
      setCreating(false);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (channelId: string, channelName: string) => {
    if (channelId === 'general') return;
    if (isDeleting) return;
    
    setIsDeleting(true);
    try {
      await onDeleteChannel(channelId, channelName);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className={`sidebar-shell${className ? ` ${className}` : ''}`} style={S.sidebar}>
      <div className="sidebar-item sidebar-workspace" style={S.workspaceName}>
        <span>▶ {t('nav.workspace')}<span className="sidebar-cn">{locale === 'en' ? '（工作区）' : ''}</span></span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span title={versionTitle(webVersion, hubVersion)} style={{ fontSize: 10, fontWeight: 400, opacity: 0.65 }}>
            web {shortVersion(webVersion.version)}
          </span>
          {onSignOut ? (
            <button type="button" onClick={onSignOut} title="Sign out" style={signOutButtonStyle}>
              OUT<span className="sidebar-cn" style={{ marginLeft: 2 }}>{locale === 'en' ? '（退出）' : ''}</span>
            </button>
          ) : null}
          <button type="button" onClick={toggleLocale} title={`Switch to ${locale === 'en' ? '中文' : 'English'}`} style={localeButtonStyle}>
            {t('locale.switch')}
          </button>
        </span>
      </div>

      <div style={{ padding: '4px 0' }}>
        <button className="sidebar-item" onClick={() => { onOpenSearch(); onNavigate?.(); }} style={navButtonStyle(false)}>
          <span style={{ flex: 1 }}>{t('nav.search')}<span className="sidebar-cn">{locale === 'en' ? '（搜索）' : ''}</span></span>
          <span style={{ fontSize: 10 }}>⌘K</span>
        </button>
        <button className={`sidebar-item${selectedView === 'tasks' ? ' sidebar-item-active' : ''}`} onClick={() => { onSelectTasks(); onNavigate?.(); }} style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          width: 'calc(100% - 8px)',
          margin: '6px 4px 8px',
          padding: '7px 10px',
          fontSize: 13,
          fontFamily: "'Courier New', monospace",
          fontWeight: 700,
          border: 'none',
          borderLeft: selectedView === 'tasks' ? '3px solid #000' : '3px solid transparent',
          borderRight: selectedView === 'tasks' ? '3px solid #000' : '3px solid transparent',
          background: selectedView === 'tasks' ? '#000' : '#fff',
          color: selectedView === 'tasks' ? '#FFD700' : '#000',
          cursor: 'pointer',
          textAlign: 'left',
        }}>
          <span style={{ flex: 1 }}>{t('nav.tasks')}<span className="sidebar-cn">{locale === 'en' ? '（任务）' : ''}</span></span>
          <span style={{ fontSize: 10 }}>{taskCount}</span>
        </button>
        <button className={`sidebar-item${selectedView === 'knowledge' ? ' sidebar-item-active' : ''}`} onClick={() => { onSelectKnowledge(); onNavigate?.(); }} style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          width: 'calc(100% - 8px)',
          margin: '0 4px 8px',
          padding: '7px 10px',
          fontSize: 13,
          fontFamily: "'Courier New', monospace",
          fontWeight: 700,
          border: 'none',
          borderLeft: selectedView === 'knowledge' ? '3px solid #000' : '3px solid transparent',
          borderRight: selectedView === 'knowledge' ? '3px solid #000' : '3px solid transparent',
          background: selectedView === 'knowledge' ? '#000' : '#fff',
          color: selectedView === 'knowledge' ? '#FFD700' : '#000',
          cursor: 'pointer',
          textAlign: 'left',
        }}>
          <span style={{ flex: 1 }}>{t('nav.knowledge')}<span className="sidebar-cn">{locale === 'en' ? '（知识库）' : ''}</span></span>
        </button>

        <SectionHeader label={`${t('nav.channels')}${locale === 'en' ? '（频道）' : ''}`} count={channels.length} action={<button onClick={() => setCreating(true)} style={miniButtonStyle}>+</button>} />
        {creating ? (
          <div style={{ margin: '2px 8px 6px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 4 }}>
              <input
                autoFocus
                value={channelName}
                onChange={(event) => {
                  setChannelName(event.target.value);
                  setChannelError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitChannel();
                  if (event.key === 'Escape') {
                    setCreating(false);
                    setChannelError('');
                  }
                }}
                style={{ border: '2px solid #000', padding: '5px 6px', fontFamily: "'Courier New', monospace", fontSize: 12, minWidth: 0 }}
              />
              <button onClick={submitChannel} style={miniButtonStyle}>OK</button>
            </div>
            {channelError ? (
              <div style={{ marginTop: 4, fontSize: 10, lineHeight: 1.3, color: '#b00020', fontWeight: 700 }}>
                {channelError}
              </div>
            ) : null}
          </div>
        ) : null}
        {channels.map((ch) => (
          <ChannelItem
            key={ch.id}
            id={ch.id}
            name={ch.name}
            active={selectedView === 'channel' && selectedChannel === ch.id}
            onClick={() => {
              onSelectChannel(ch.id);
              onNavigate?.();
            }}
            onDelete={ch.id === 'general' || isDeleting ? undefined : () => handleDelete(ch.id, ch.name)}
          />
        ))}

        <SectionHeader label={`${t('nav.agents')}${locale === 'en' ? '（智能体）' : ''}`} count={agents.length} style={{ marginTop: 8 }} action={<button onClick={() => { onOpenAgents(); onNavigate?.(); }} style={miniButtonStyle}>MANAGE<span className="sidebar-cn" style={{ marginLeft: 2 }}>{locale === 'en' ? '（管理）' : ''}</span></button>} />
        {agents.length === 0 && <EmptyHint text="no agents" />}
        {agents.map((a) => {
          const latestActivity = activitiesByAgent[a.id]?.[0];
          return (
          <button key={a.id} className={`sidebar-item${selectedAgentId === a.id ? ' sidebar-item-active' : ''}`} onClick={() => { onSelectAgent(a.id); onNavigate?.(); }} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            width: 'calc(100% - 8px)',
            margin: '1px 4px',
            padding: '5px 10px',
            fontSize: 12,
            fontFamily: "'Courier New', monospace",
            border: 'none',
            borderLeft: selectedAgentId === a.id ? '3px solid #000' : '3px solid transparent',
            borderRight: selectedAgentId === a.id ? '3px solid #000' : '3px solid transparent',
            background: selectedAgentId === a.id ? '#fff' : 'transparent',
            color: '#000',
            cursor: 'pointer',
            textAlign: 'left',
          }}>
            <PresenceAvatar
              name={a.displayName ?? a.name}
              isAgent
              status={a.status as any}
              latestActivity={latestActivity}
              size={16}
            />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
              {a.displayName ?? a.name}
            </span>
            <span style={{ fontSize: 9, opacity: 0.78, fontWeight: 700 }}>{presenceLabel(a.status as any, latestActivity, true)}</span>
            <span style={{
              fontSize: 9,
              fontWeight: 700,
              border: '1.5px solid #000',
              padding: '0 4px',
              background: '#fff',
              letterSpacing: '0.5px',
            }}>
              {a.runtime.toUpperCase()}
            </span>
          </button>
          );
        })}

        <SectionHeader label={`${t('nav.machines')}${locale === 'en' ? '（机器）' : ''}`} count={machines.length} style={{ marginTop: 8 }} />
        {machines.length === 0 && <EmptyHint text="no daemon connected（无守护进程连接）" />}
        {machines.map((m) => (
          <div key={m.id} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '4px 14px',
            fontSize: 12,
          }}>
            <span style={{
              width: 8,
              height: 8,
              background: m.status === 'online' ? '#00c853' : '#555',
              border: '1.5px solid #000',
              flexShrink: 0,
            }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
              {m.hostname}
            </span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 'auto', padding: '8px 14px 12px', fontSize: 10, lineHeight: 1.5, opacity: 0.72 }}>
        <div>WEB {shortVersion(webVersion.version)}</div>
        <div>HUB {hubVersion ? shortVersion(hubVersion.version) : '...'}</div>
      </div>
    </div>
  );
}

function shortVersion(version: string): string {
  return version.length > 12 ? `${version.slice(0, 12)}` : version;
}

function versionTitle(webVersion: VersionInfo, hubVersion?: VersionInfo): string {
  const web = `web ${webVersion.version}${webVersion.commit ? ` (${webVersion.commit})` : ''}`;
  const hub = hubVersion ? `hub ${hubVersion.version}${hubVersion.commit ? ` (${hubVersion.commit})` : ''}` : 'hub loading';
  return `${web}\n${hub}`;
}

const miniButtonStyle: React.CSSProperties = {
  border: '2px solid #000',
  background: '#fff',
  color: '#000',
  fontFamily: "'Courier New', monospace",
  fontWeight: 700,
  cursor: 'pointer',
  minWidth: 24,
  height: 22,
};

const signOutButtonStyle: React.CSSProperties = {
  border: '1.5px solid #000',
  background: '#fff',
  color: '#000',
  fontFamily: "'Courier New', monospace",
  fontSize: 9,
  fontWeight: 700,
  cursor: 'pointer',
  padding: '1px 4px',
};

const localeButtonStyle: React.CSSProperties = {
  border: '1.5px solid #000',
  background: '#fff',
  color: '#000',
  fontFamily: "'Courier New', monospace",
  fontSize: 9,
  fontWeight: 700,
  cursor: 'pointer',
  padding: '1px 4px',
};

function navButtonStyle(active: boolean): React.CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    width: 'calc(100% - 8px)',
    margin: '6px 4px 4px',
    padding: '7px 10px',
    fontSize: 13,
    fontFamily: "'Courier New', monospace",
    fontWeight: 700,
    border: 'none',
    borderLeft: active ? '3px solid #000' : '3px solid transparent',
    borderRight: active ? '3px solid #000' : '3px solid transparent',
    background: active ? '#000' : '#fff',
    color: active ? '#FFD700' : '#000',
    cursor: 'pointer',
    textAlign: 'left',
  };
}

function SectionHeader({ label, count, action, style }: { label: string; count: number; action?: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ ...S.sectionHeader, ...style }}>
      <span>{label}</span>
      {action ?? (count > 0 && (
        <span style={{
          fontSize: 10,
          fontWeight: 700,
          background: '#000',
          color: '#FFD700',
          padding: '1px 5px',
          minWidth: 18,
          textAlign: 'center',
        }}>
          {count}
        </span>
      ))}
    </div>
  );
}

function ChannelItem({ id, name, active, onClick, onDelete }: { id: string; name: string; active: boolean; onClick: () => void; onDelete?: () => void }) {
  return (
    <div
      className={`sidebar-item${active ? ' sidebar-item-active' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 14px',
        fontSize: 13,
        fontWeight: active ? 700 : 500,
        cursor: 'pointer',
        background: active ? '#FF4D8D' : 'transparent',
        color: active ? '#fff' : '#000',
        borderLeft: active ? '3px solid #000' : '3px solid transparent',
        borderRight: active ? '3px solid #000' : '3px solid transparent',
        margin: '1px 4px',
      }}
    >
      <span style={{ fontSize: 14, opacity: 0.7 }}>#</span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
      {onDelete ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            event.preventDefault();
            onDelete();
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onDelete();
            }
          }}
          title={`Delete ${id}`}
          style={{ border: '1.5px solid #000', background: '#fff', color: '#000', fontWeight: 700, cursor: 'pointer', height: 20, minWidth: 20 }}
        >
          x
        </button>
      ) : null}
    </div>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div style={{ padding: '3px 14px', fontSize: 11, opacity: 0.5, fontStyle: 'italic' }}>{text}</div>
  );
}
