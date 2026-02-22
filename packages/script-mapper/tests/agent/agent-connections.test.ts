import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';
import type { WorkflowJSON } from '../../src/types';

describe('ScriptMapper - Agent Connection Types', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });

  describe('AI Connection Types', () => {
    it('should create ai_languageModel connection from LLM to agent', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/chat' });
        const agent = n8n.agent(webhook, { tools: [] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test ai_languageModel connection');

      // Check LLM node exists
      const llmNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llmNode).toBeDefined();

      // Check ai_languageModel connection
      expect(result.connections[llmNode!.name]).toBeDefined();
      expect(result.connections[llmNode!.name]['ai_languageModel']).toBeDefined();
      expect(result.connections[llmNode!.name]['ai_languageModel'][0][0]).toEqual({
        node: 'Agent1',
        type: 'ai_languageModel',
        index: 0
      });
    });

    it('should create ai_memory connection from memory to agent', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/chat' });
        const agent = n8n.agent(webhook, { tools: [] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test ai_memory connection');

      // Check memory node exists
      const memoryNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(memoryNode).toBeDefined();

      // Check ai_memory connection
      expect(result.connections[memoryNode!.name]).toBeDefined();
      expect(result.connections[memoryNode!.name]['ai_memory']).toBeDefined();
      expect(result.connections[memoryNode!.name]['ai_memory'][0][0]).toEqual({
        node: 'Agent1',
        type: 'ai_memory',
        index: 0
      });
    });

    it('should create ai_tool connections from tools to agent', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/assistant' });
        
        const tool1 = n8n.newTool({ name: 'tool_1' });
        const result1 = n8n.code(tool1.input, { jsCode: 'return {}' });
        
        const tool2 = n8n.newTool({ name: 'tool_2' });
        const result2 = n8n.code(tool2.input, { jsCode: 'return {}' });
        
        const agent = n8n.agent(webhook, { tools: [tool1, tool2] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test ai_tool connections');

      // Find the code tool nodes (single-node tools become codeTool)
      const codeTools = result.nodes.filter(n => n.type === 'n8n-nodes-base.codeTool');
      expect(codeTools).toHaveLength(2);
      
      // Check both tools have ai_tool connections
      codeTools.forEach(toolNode => {
        expect(result.connections[toolNode.name]).toBeDefined();
        expect(result.connections[toolNode.name]['ai_tool']).toBeDefined();
        expect(result.connections[toolNode.name]['ai_tool'][0][0]).toEqual({
          node: 'Agent1',
          type: 'ai_tool',
          index: 0
        });
      });
    });

    it('should maintain main connections alongside AI connections', async () => {
      const script = `
        const trigger = n8n.scheduleTrigger({ 
          rule: { interval: [{ field: 'hours', hoursInterval: 1 }] } 
        });
        
        const tool = n8n.newTool({ name: 'data_tool' });
        const processed = n8n.set(tool.input, { values: { processed: true } });
        
        const agentResult = n8n.agent(trigger, { tools: [tool] });
        
        const saved = n8n.postgres.database.insert(agentResult, {
          table: 'agent_responses'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test mixed connection types');

      // Check main connections
      expect(result.connections.ScheduleTrigger1?.main?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'main',
        index: 0
      });

      expect(result.connections.Agent1?.main?.[0]?.[0]).toEqual({
        node: 'Postgres1',
        type: 'main',
        index: 0
      });

      // Check AI connections still exist
      // Single-node tool becomes setTool
      const setTool = result.nodes.find(n => n.type === 'n8n-nodes-base.setTool');
      expect(setTool).toBeDefined();
      expect(result.connections[setTool!.name]?.['ai_tool']).toBeDefined();
      
      const llmNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llmNode).toBeDefined();
      expect(result.connections[llmNode!.name]?.['ai_languageModel']).toBeDefined();
      
      const memoryNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(memoryNode).toBeDefined();
      expect(result.connections[memoryNode!.name]?.['ai_memory']).toBeDefined();
    });
  });

  describe('Connection Type Validation', () => {
    it('should handle all connection outputs properly', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test' });
        
        const analysisTool = n8n.newTool({ name: 'analyzer' });
        const analysis = n8n.code(analysisTool.input, { jsCode: 'return { analyzed: true }' });
        
        const agent = n8n.agent(webhook, { tools: [analysisTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test all connection outputs');

      // Verify each node has the correct output types in connections
      const connections = result.connections;
      
      // Only nodes with outgoing connections appear in the connections object
      // Webhook connects to Agent
      if (connections.Webhook1) {
        expect(connections.Webhook1).toHaveProperty('main');
        expect(connections.Webhook1).not.toHaveProperty('ai_languageModel');
        expect(connections.Webhook1).not.toHaveProperty('ai_memory');
        expect(connections.Webhook1).not.toHaveProperty('ai_tool');
      }
      
      // Find actual node names
      const llmNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      const memoryNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      const codeTool = result.nodes.find(n => n.type === 'n8n-nodes-base.codeTool');
      
      // LLM has only ai_languageModel output
      expect(connections[llmNode!.name]).toHaveProperty('ai_languageModel');
      expect(connections[llmNode!.name]).not.toHaveProperty('main');
      
      // Memory has only ai_memory output
      expect(connections[memoryNode!.name]).toHaveProperty('ai_memory');
      expect(connections[memoryNode!.name]).not.toHaveProperty('main');
      
      // Tool has only ai_tool output
      expect(connections[codeTool!.name]).toHaveProperty('ai_tool');
      expect(connections[codeTool!.name]).not.toHaveProperty('main');
      
      // Agent has no outputs in this test (nothing connected from it)
      // So it won't appear in connections object
      expect(connections.Agent1).toBeUndefined();
    });
  });

  describe('Multiple Agents', () => {
    it('should handle multiple independent agents', async () => {
      const script = `
        const webhook1 = n8n.webhook({ path: '/agent1' });
        const webhook2 = n8n.webhook({ path: '/agent2' });
        
        const sharedTool = n8n.newTool({ name: 'shared_tool' });
        const toolResult = n8n.httpRequest(sharedTool.input, { url: 'https://api.example.com' });
        
        const agent1 = n8n.agent(webhook1, { tools: [sharedTool] });
        const agent2 = n8n.agent(webhook2, { tools: [sharedTool] });
        
        const combined = n8n.merge([agent1, agent2]);
      `;

      const result = await mapper.mapToWorkflow(script, 'Multiple agents with shared tool');

      // Should have 2 agents, each with their own LLM and memory
      const agents = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.agent');
      expect(agents).toHaveLength(2);
      
      const llms = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llms).toHaveLength(2);
      
      const memories = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(memories).toHaveLength(2);
      
      // Each agent gets its own copy of the tool (single-node tool becomes httpRequestTool)
      const tools = result.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(tools).toHaveLength(2);
      
      // Each tool connects to its respective agent
      const httpTool1 = tools.find(t => result.connections[t.name]?.['ai_tool']?.[0]?.[0]?.node === 'Agent1');
      const httpTool2 = tools.find(t => result.connections[t.name]?.['ai_tool']?.[0]?.[0]?.node === 'Agent2');
      
      expect(httpTool1).toBeDefined();
      expect(httpTool2).toBeDefined();
    });

    it('should handle agent chains', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/chain' });
        
        const analyzerTool = n8n.newTool({ name: 'analyzer' });
        const analysis = n8n.code(analyzerTool.input, { jsCode: 'return { analysis: "..." }' });
        
        const firstAgent = n8n.agent(webhook, {
          tools: [analyzerTool],
          options: { systemMessage: 'Analyze the input data' }
        });
        
        const summarizerTool = n8n.newTool({ name: 'summarizer' });
        const summary = n8n.code(summarizerTool.input, { jsCode: 'return { summary: "..." }' });
        
        const secondAgent = n8n.agent(firstAgent, {
          tools: [summarizerTool],
          options: { systemMessage: 'Summarize the analysis' }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Agent chain');

      // Check main connection between agents
      expect(result.connections.Agent1?.main?.[0]?.[0]).toEqual({
        node: 'Agent2',
        type: 'main',
        index: 0
      });
      
      // Each agent should have its own LLM and memory
      const llmNodes = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llmNodes).toHaveLength(2);
      
      const agent1LLM = result.connections[llmNodes[0].name]?.['ai_languageModel']?.[0]?.[0];
      expect(agent1LLM?.node).toBe('Agent1');
      
      const agent2LLM = result.connections[llmNodes[1].name]?.['ai_languageModel']?.[0]?.[0];
      expect(agent2LLM?.node).toBe('Agent2');
    });
  });

  describe('Edge Cases', () => {
    it('should handle agent with no tools', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/simple' });
        const agent = n8n.agent(webhook, { tools: [] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Agent without tools');

      // Should still create agent, LLM, and memory
      expect(result.nodes).toHaveLength(4); // Webhook, Agent, LLM, Memory
      
      // No tool connections
      const toolConnections = Object.entries(result.connections)
        .filter(([_, conns]: [string, any]) => conns['ai_tool'] !== undefined);
      expect(toolConnections).toHaveLength(0);
    });
  });
});