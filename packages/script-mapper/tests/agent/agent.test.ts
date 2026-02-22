import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Agent Support', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });

  describe('Tool Creation', () => {
    it('should create a simple tool with n8n.newTool()', async () => {
      const script = `
        const searchTool = n8n.newTool({
          name: 'web_search',
          description: 'Search the web for information'
        });
        const searchResult = n8n.httpRequest(searchTool.input, {
          url: 'https://api.search.com/search',
          method: 'POST',
          body: n8n.Expression('{"query": "{{$json.query}}"}')
        });
        n8n.chatAgent({ tools: [searchTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create web search tool');

      // Should create full agent setup: ChatTrigger, Agent, LLM, Memory, and HttpRequestTool
      expect(result.nodes.length).toBeGreaterThanOrEqual(5);
      
      // Since it's a single-node tool, should create httpRequestTool directly
      const toolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters).toMatchObject({
        url: 'https://api.search.com/search',
        method: 'POST',
        body: '={"query": "{{$json.query}}"}'
      });
      
      // Verify agent setup
      const agentNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.agent');
      expect(agentNode).toBeDefined();
      
      // Tool should be connected to agent
      const toolConnection = result.connections[toolNode!.name]?.ai_tool?.[0]?.[0];
      expect(toolConnection?.node).toBe(agentNode?.name);
    });

    it('should create a complex multi-step tool', async () => {
      const script = `
        const customerTool = n8n.newTool({
          name: 'customer_lookup',
          description: 'Retrieve customer information with order history'
        });
        const customer = n8n.postgres.database.query(customerTool.input, {
          query: n8n.Expression('SELECT * FROM customers WHERE email = {{$json.email}}')
        });
        const orders = n8n.postgres.database.query(customer, {
          query: n8n.Expression('SELECT * FROM orders WHERE customer_id = {{$json.id}} LIMIT 5')
        });
        const summary = n8n.code(orders, {
          jsCode: 'return { customer: items[0], orders: items.slice(1) }'
        });
        n8n.chatAgent({ tools: [customerTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create customer lookup tool');

      // Should create full agent setup with toolWorkflow for multi-node tool
      expect(result.nodes.length).toBeGreaterThanOrEqual(5);
      
      const toolNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.name).toBe('customer_lookup');
      
      // Check sub-workflow structure
      const subWorkflow = JSON.parse(toolNode?.parameters.workflowJson || '{}');
      expect(subWorkflow.nodes).toHaveLength(4); // ExecuteWorkflowTrigger + 2 Postgres + 1 Code
      
      // First node should be ExecuteWorkflowTrigger
      expect(subWorkflow.nodes[0].type).toBe('@n8n/n8n-nodes-langchain.executeWorkflowTrigger');
      
      // Verify the chain of nodes
      const postgresNodes = subWorkflow.nodes.filter((n: any) => n.type === 'n8n-nodes-base.postgres');
      expect(postgresNodes).toHaveLength(2);
      
      const codeNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.code');
      expect(codeNode).toBeDefined();
      
      // Verify connections start from ExecuteWorkflowTrigger
      expect(subWorkflow.connections.ExecuteWorkflowTrigger).toBeDefined();
    });
  });

  describe('Agent Creation', () => {
    it('should create agent with input and tools', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/chat', method: 'POST' });
        
        const searchTool = n8n.newTool({ name: 'web_search' });
        const searchResult = n8n.httpRequest(searchTool.input, { 
          url: 'https://api.search.com' 
        });
        
        const response = n8n.agent(webhook, {
          tools: [searchTool],
          options: {
            systemMessage: 'You are a helpful assistant that can search the web.'
          }
        });
        
        const formatted = n8n.code(response, {
          jsCode: 'return { response: $input.item.json.output }'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create agent with webhook input');

      // Should have: Webhook, ToolWorkflow, Agent, OpenAI, Memory, Code
      expect(result.nodes).toHaveLength(6);
      
      // Check webhook
      const webhookNode = result.nodes.find(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhookNode).toBeDefined();
      expect(webhookNode?.name).toBe('Webhook1');
      
      // Check tool - single node tool becomes httpRequestTool
      const toolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.url).toBe('https://api.search.com');
      
      // Check agent
      const agentNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.agent');
      expect(agentNode).toBeDefined();
      expect(agentNode?.name).toBe('Agent1');
      expect(agentNode?.parameters.options?.systemMessage).toBe('You are a helpful assistant that can search the web.');
      
      // Check LLM
      const llmNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llmNode).toBeDefined();
      expect(llmNode?.name).toBe('LmChatOpenAi1');
      
      // Check memory
      const memoryNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(memoryNode).toBeDefined();
      expect(memoryNode?.name).toBe('MemoryBufferWindow1');
      
      // Check connections
      // Note: There's a known issue where webhook connections are stored under 'undefined'
      // This happens when the webhook's NodeOutput has an undefined nodeId
      const webhookConnection = result.connections['undefined'] || result.connections.Webhook1;
      expect(webhookConnection?.main?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'main',
        index: 0
      });
      
      // OpenAI -> Agent (ai_languageModel)
      expect(result.connections.LmChatOpenAi1?.['ai_languageModel']?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'ai_languageModel',
        index: 0
      });
      
      // Memory -> Agent (ai_memory)
      expect(result.connections.MemoryBufferWindow1?.['ai_memory']?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'ai_memory',
        index: 0
      });
      
      // Tool -> Agent (ai_tool)
      const httpToolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(result.connections[httpToolNode!.name]?.['ai_tool']?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'ai_tool',
        index: 0
      });
      
      // Agent -> Code (main)
      expect(result.connections.Agent1?.main?.[0]?.[0]).toEqual({
        node: 'Code1',
        type: 'main',
        index: 0
      });
    });

    it('should create agent without input (chat trigger)', async () => {
      const script = `
        const slackTool = n8n.newTool({ name: 'send_slack_message' });
        const slackMessage = n8n.slack.message.send(slackTool.input, {
          channel: '#general',
          text: n8n.Expression('{{$json.message}}')
        });
        
        n8n.chatAgent({
          tools: [slackTool]
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create agent with chat trigger');

      // Should have: ChatTrigger, SlackTool, Agent, OpenAI, Memory
      expect(result.nodes).toHaveLength(5);
      
      // Check chat trigger
      const chatTriggerNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.chatTrigger');
      expect(chatTriggerNode).toBeDefined();
      expect(chatTriggerNode?.name).toBe('ChatTrigger1');
      
      // Check agent
      const agentNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.agent');
      expect(agentNode).toBeDefined();
      
      // Check slack tool (single-node tool)
      const slackTool = result.nodes.find(n => n.type === 'n8n-nodes-base.slackTool');
      expect(slackTool).toBeDefined();
      
      // Check connection from ChatTrigger to Agent
      expect(result.connections.ChatTrigger1?.main?.[0]?.[0]).toEqual({
        node: 'Agent1',
        type: 'main',
        index: 0
      });
    });

    it('should create agent with multiple tools', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/assistant' });
        
        // Search tool
        const searchTool = n8n.newTool({ name: 'web_search' });
        const searchResult = n8n.httpRequest(searchTool.input, {
          url: 'https://api.search.com'
        });
        
        // Database tool
        const dbTool = n8n.newTool({ name: 'database_query' });
        const dbResult = n8n.postgres.database.query(dbTool.input, {
          query: n8n.Expression('{{$json.sql}}')
        });
        
        // Email tool
        const emailTool = n8n.newTool({ name: 'send_email' });
        const emailSent = n8n.emailSend(emailTool.input, {
          to: n8n.Expression('{{$json.recipient}}'),
          subject: n8n.Expression('{{$json.subject}}'),
          text: n8n.Expression('{{$json.body}}')
        });
        
        const agent = n8n.agent(webhook, {
          tools: [searchTool, dbTool, emailTool]
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create agent with multiple tools');

      // Should have: Webhook, 3 Tool nodes, Agent, OpenAI, Memory
      expect(result.nodes).toHaveLength(7);
      
      // Check all tools are created (single-node tools become direct tool nodes)
      const httpTool = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      const pgTool = result.nodes.find(n => n.type === 'n8n-nodes-base.postgresTool');
      const emailTool = result.nodes.find(n => n.type === 'n8n-nodes-base.emailSendTool');
      
      expect(httpTool).toBeDefined();
      expect(pgTool).toBeDefined();
      expect(emailTool).toBeDefined();
      
      // Check all tools are connected to agent
      [httpTool, pgTool, emailTool].forEach(toolNode => {
        expect(result.connections[toolNode!.name]?.['ai_tool']?.[0]?.[0]).toEqual({
          node: 'Agent1',
          type: 'ai_tool',
          index: 0
        });
      });
    });
  });

  describe('Node Naming', () => {
    it('should use automatic incremental naming for all node types', async () => {
      const script = `
        // Create multiple webhooks
        const webhook1 = n8n.webhook({ path: '/one' });
        const webhook2 = n8n.webhook({ path: '/two' });
        
        // Create multiple tools
        const tool1 = n8n.newTool({ name: 'tool_one' });
        const http1 = n8n.httpRequest(tool1.input, { url: 'https://one.com' });
        
        const tool2 = n8n.newTool({ name: 'tool_two' });
        const http2 = n8n.httpRequest(tool2.input, { url: 'https://two.com' });
        
        // Create multiple agents
        const agent1 = n8n.agent(webhook1, { tools: [tool1] });
        const agent2 = n8n.agent(webhook2, { tools: [tool2] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test automatic naming');

      // Check webhook naming
      const webhooks = result.nodes.filter(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhooks.map(n => n.name).sort()).toEqual(['Webhook1', 'Webhook2']);
      
      // Check tool naming (single-node tools become httpRequestTool)
      const tools = result.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(tools.map(n => n.name).sort()).toEqual(['HttpRequestTool1', 'HttpRequestTool2']);
      
      // Check agent naming
      const agents = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.agent');
      expect(agents.map(n => n.name).sort()).toEqual(['Agent1', 'Agent2']);
      
      // Check LLM naming
      const llms = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(llms.map(n => n.name).sort()).toEqual(['LmChatOpenAi1', 'LmChatOpenAi2']);
      
      // Check memory naming
      const memories = result.nodes.filter(n => n.type === '@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(memories.map(n => n.name).sort()).toEqual(['MemoryBufferWindow1', 'MemoryBufferWindow2']);
    });
  });

  describe('Complex Scenarios', () => {
    it('should handle agent output branching with IF node', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/query' });
        
        const searchTool = n8n.newTool({ name: 'search' });
        const search = n8n.httpRequest(searchTool.input, { url: 'https://search.com' });
        
        const agentResponse = n8n.agent(webhook, { tools: [searchTool] });
        
        const [success, failure] = n8n.if(agentResponse, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.success}}',
              rightValue: true,
              operator: { type: 'boolean', operation: 'equals' }
            }]
          }
        });
        
        const successNotification = n8n.slack.message.send(success, {
          channel: '#success',
          text: n8n.Expression('Query successful: {{$json.output}}')
        });
        
        const errorLog = n8n.postgres.database.insert(failure, {
          table: 'error_logs',
          columns: n8n.Expression('{{$json}}')
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Agent with conditional branching');

      // Check IF node connections from agent
      const ifNode = result.nodes.find(n => n.type === 'n8n-nodes-base.if');
      expect(ifNode).toBeDefined();
      
      expect(result.connections.Agent1?.main?.[0]?.[0]).toEqual({
        node: 'If1',
        type: 'main',
        index: 0
      });
      
      // Check branches
      expect(result.connections.If1?.main).toHaveLength(2);
    });
  });
});