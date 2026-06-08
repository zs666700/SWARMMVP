import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { getStore } from '../db.js';
import { daemonRegistry } from '../daemonRegistry.js';
import { eventBus } from '../events.js';
import { CreateMessageRequestSchema } from '@crewden/shared';
import { toAgentDelivery, toRuntimeConfig } from '@crewden/hub-core';
import { buildOpenTaskSummary } from '../taskDelivery.js';
import { parseMentions } from '../mentions.js';

export async function messageRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>('/api/channels/:id/messages', async (req, reply) => {
    const store = getStore();
    const channel = await store.getChannel(req.params.id);
    if (!channel) return reply.status(404).send({ error: 'Channel not found' });

    const parsed = CreateMessageRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request body', issues: parsed.error.issues });
    }
    const { senderName, content, agentId, threadRootId } = parsed.data;
    let normalizedThreadRootId = threadRootId;
    if (threadRootId) {
      const thread = await store.getThread(threadRootId);
      if (!thread) return reply.status(404).send({ error: 'Thread root not found' });
      if (thread.root.channelId !== req.params.id) return reply.status(400).send({ error: 'Thread root belongs to another channel' });
      normalizedThreadRootId = thread.root.id;
    }

    const mentions = parseMentions(content, await store.listAgents());
    const message = await store.createMessage({
      id: nanoid(),
      channelId: req.params.id,
      senderName,
      content,
      agentId,
      threadRootId: normalizedThreadRootId,
      mentions,
    });

    if (message.threadRootId) {
      const thread = await store.getThread(message.threadRootId);
      if (thread) eventBus.emit({ type: 'thread:message:new', root: thread.root, message });
    } else {
      eventBus.emit({ type: 'message:new', message });
    }

    // Collect all target agents (explicit agentId + @mentions), deduplicated
    const targetAgentIds = new Set<string>();
    if (agentId) targetAgentIds.add(agentId);
    for (const mention of mentions ?? []) {
      if (mention.type === 'agent') targetAgentIds.add(mention.id);
    }

    for (const targetAgentId of targetAgentIds) {
      const agent = await store.getAgent(targetAgentId);
      if (agent?.machineId && agent.status !== 'inactive') {
        daemonRegistry.send(agent.machineId, {
          type: 'agent:deliver',
          agentId: agent.id,
          seq: Date.now(),
          message: toAgentDelivery(message, channel),
          channelId: channel.id,
          config: toRuntimeConfig(agent),
          inboxSummary: await buildOpenTaskSummary(agent),
        });
      }
    }

    return reply.status(201).send(message);
  });

  app.get<{ Params: { id: string } }>('/api/messages/:id/thread', async (req, reply) => {
    const thread = await getStore().getThread(req.params.id);
    if (!thread) return reply.status(404).send({ error: 'Message not found' });
    return thread;
  });
}
