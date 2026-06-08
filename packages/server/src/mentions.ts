import type { Agent, Mention } from '@crewden/shared';

/**
 * Parse @mentions from message content.
 * Detects @user (for human user) and @displayName / @name (for known agents).
 */
export function parseMentions(content: string, agents: Agent[]): Mention[] | undefined {
  const mentions = new Map<string, Mention>();
  if (/@user\b/.test(content)) mentions.set('user:user', { type: 'user', id: 'user', label: 'user' });
  for (const agent of agents) {
    const labels = [agent.displayName, agent.name].filter(Boolean) as string[];
    for (const label of labels) {
      if (content.includes(`@${label}`)) {
        mentions.set(`agent:${agent.id}`, { type: 'agent', id: agent.id, label });
        break;
      }
    }
  }
  return mentions.size ? [...mentions.values()] : undefined;
}
