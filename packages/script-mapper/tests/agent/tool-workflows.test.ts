import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';
import type { WorkflowJSON } from '../../src/types';

describe('ScriptMapper - Tool Workflows', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  
  // Helper to find tool nodes in the workflow
  const findToolNodes = (workflow: WorkflowJSON) => {
    return workflow.nodes.filter(n => 
      n.type.includes('Tool') || 
      n.type === '@n8n/n8n-nodes-langchain.toolWorkflow'
    );
  };
  
  // Helper to find a specific node by type
  const findNodeByType = (workflow: WorkflowJSON, type: string) => {
    return workflow.nodes.find(n => n.type === type);
  };
  
  // Helper to find agent node
  const findAgentNode = (workflow: WorkflowJSON) => {
    return workflow.nodes.find(n => 
      n.type === '@n8n/n8n-nodes-langchain.agent' || 
      n.type === '@n8n/n8n-nodes-langchain.conversationalAgent'
    );
  };
  
  // Helper to find tool connections to agent
  const findToolConnections = (workflow: WorkflowJSON, agentNodeId: string) => {
    return Object.entries(workflow.connections)
      .filter(([nodeId, targets]) => {
        const node = workflow.nodes.find(n => n.name === nodeId);
        return node && (node.type.includes('Tool') || node.type === '@n8n/n8n-nodes-langchain.toolWorkflow') &&
               targets.ai_tool?.[0]?.some((t: any) => t.node === agentNodeId);
      })
      .map(([nodeId]) => nodeId);
  };
  
  // Helper to parse tool workflow JSON
  const parseToolWorkflow = (toolNode: any) => {
    return JSON.parse(toolNode.parameters.workflowJson || '{}');
  };

  describe('Tool Creation with n8n.newTool()', () => {
    it('should create a single-node tool as direct tool node', async () => {
      const script = `
        const myTool = n8n.newTool();
        const result = n8n.httpRequest(myTool.input, {
          url: 'https://api.example.com/data'
        });
        n8n.chatAgent({ tools: [myTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create unnamed tool');

      // Should have: ChatTrigger, Agent, LLM, Memory, and HttpRequestTool
      expect(result.nodes.length).toBeGreaterThanOrEqual(5);
      
      // Find the http request tool node
      const toolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.url).toBe('https://api.example.com/data');
      
      // Verify agent setup
      const agentNode = findAgentNode(result);
      expect(agentNode).toBeDefined();
      
      // Verify tool is connected to agent
      const toolConnections = findToolConnections(result, agentNode!.name);
      expect(toolConnections).toContain(toolNode?.name);
    });

    it('should create a single-node tool with codeTool', async () => {
      const script = `
        const calcTool = n8n.newTool({ name: 'calculator' });
        const result = n8n.code(calcTool.input, {
          jsCode: 'return { result: $input.item.json.a + $input.item.json.b }'
        });
        n8n.chatAgent({ tools: [calcTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create named tool');

      // Should have code tool (single node tools become direct tool nodes)
      const toolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.codeTool');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.jsCode).toContain('result: $input.item.json.a + $input.item.json.b');
    });

    it('should create httpRequestTool for single HTTP node', async () => {
      const script = `
        const weatherTool = n8n.newTool({
          name: 'get_weather',
          description: 'Get current weather for a location'
        });
        const weather = n8n.httpRequest(weatherTool.input, {
          url: n8n.Expression('https://api.weather.com/v1/location/{{$json.location}}'),
          method: 'GET'
        });
        n8n.chatAgent({ tools: [weatherTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Create tool with full metadata');

      const toolNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequestTool');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.url).toBe('=https://api.weather.com/v1/location/{{$json.location}}');
      expect(toolNode?.parameters.method).toBe('GET');
    });
  });

  describe('Tool Workflow Structure', () => {
    it('should NOT wrap single node in tool workflow', async () => {
      const script = `
        const tool = n8n.newTool({ name: 'simple_tool' });
        const output = n8n.set(tool.input, {
          values: { message: 'Hello from tool' }
        });
        n8n.chatAgent({ tools: [tool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Single node tool');

      // Should create setTool directly, not toolWorkflow
      const setTool = result.nodes.find(n => n.type === 'n8n-nodes-base.setTool');
      expect(setTool).toBeDefined();
      expect(setTool?.parameters.values).toEqual({ message: 'Hello from tool' });
      
      // Should NOT have toolWorkflow node
      const toolWorkflowNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolWorkflowNode).toBeUndefined();
    });

    it('should create toolWorkflow for multi-node tools with ExecuteWorkflowTrigger', async () => {
      const script = `
        const processingTool = n8n.newTool({
          name: 'data_processor',
          description: 'Process data through multiple steps'
        });
        
        const filtered = n8n.filter(processingTool.input, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.active}}',
              rightValue: true,
              operator: { type: 'boolean', operation: 'equals' }
            }]
          }
        });
        
        const transformed = n8n.code(filtered, {
          jsCode: 'return items.map(item => ({ ...item.json, processed: true }))'
        });
        
        const sorted = n8n.sort(transformed, {
          sortFieldsUi: {
            sortField: [{
              fieldName: 'priority',
              order: 'descending'
            }]
          }
        });
        n8n.chatAgent({ tools: [processingTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Multi-step tool');

      // Find toolWorkflow node
      const toolNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.name).toBe('data_processor');
      expect(toolNode?.parameters.description).toBe('Process data through multiple steps');
      
      const subWorkflow = JSON.parse(toolNode?.parameters.workflowJson || '{}');
      
      // Should have ExecuteWorkflowTrigger + Filter + Code + Sort
      expect(subWorkflow.nodes).toHaveLength(4);
      
      // First node should be ExecuteWorkflowTrigger
      const triggerNode = subWorkflow.nodes[0];
      expect(triggerNode.type).toBe('@n8n/n8n-nodes-langchain.executeWorkflowTrigger');
      expect(triggerNode.name).toBe('ExecuteWorkflowTrigger');
      
      // Verify other node types
      const otherNodes = subWorkflow.nodes.slice(1).map((n: any) => n.type).sort();
      expect(otherNodes).toEqual([
        'n8n-nodes-base.code',
        'n8n-nodes-base.filter',
        'n8n-nodes-base.sort'
      ]);
      
      // Verify linear connections starting from ExecuteWorkflowTrigger
      expect(subWorkflow.connections.ExecuteWorkflowTrigger?.main?.[0]?.[0].node).toBe('Filter1');
      expect(subWorkflow.connections.Filter1?.main?.[0]?.[0].node).toBe('Code1');
      expect(subWorkflow.connections.Code1?.main?.[0]?.[0].node).toBe('Sort1');
    });

    it('should handle branching tool workflow with ExecuteWorkflowTrigger', async () => {
      const script = `
        const routingTool = n8n.newTool({
          name: 'smart_router',
          description: 'Route requests based on type'
        });
        
        const [typeA, typeB, other] = n8n.switch(routingTool.input, {
          mode: 'expression',
          output: 'all',
          rules: {
            rules: [
              { output: 0, outputKey: 'typeA', expression: { value1: '={{$json.type}}', value2: 'A' } },
              { output: 1, outputKey: 'typeB', expression: { value1: '={{$json.type}}', value2: 'B' } }
            ],
            fallbackOutput: 2
          }
        });
        
        const processedA = n8n.httpRequest(typeA, { url: 'https://api.example.com/processA' });
        const processedB = n8n.postgres.database.query(typeB, { query: 'SELECT * FROM type_b_data' });
        const processedOther = n8n.set(other, { values: { status: 'unknown_type' } });
        
        const merged = n8n.merge([processedA, processedB, processedOther]);

        n8n.chatAgent({ tools: [routingTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Branching tool workflow');

      const toolNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolNode).toBeDefined();
      
      const subWorkflow = JSON.parse(toolNode?.parameters.workflowJson || '{}');
      
      // Should have ExecuteWorkflowTrigger + Switch + 3 processing nodes
      // Note: Merge is created outside tool context, so not included in tool workflow
      expect(subWorkflow.nodes).toHaveLength(5);
      
      // First node should be ExecuteWorkflowTrigger
      expect(subWorkflow.nodes[0].type).toBe('@n8n/n8n-nodes-langchain.executeWorkflowTrigger');
      expect(subWorkflow.nodes[0].name).toBe('ExecuteWorkflowTrigger');
      
      // Verify switch branches
      const switchNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.switch');
      expect(switchNode).toBeDefined();
      
      // ExecuteWorkflowTrigger should connect to Switch
      expect(subWorkflow.connections.ExecuteWorkflowTrigger?.main?.[0]?.[0].node).toBe(switchNode?.name);
      
      // Since merge is outside tool context, verify that all three branches have outputs
      // that would connect to the merge
      const httpNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.httpRequest');
      const postgresNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.postgres');
      const setNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.set');
      
      expect(httpNode).toBeDefined();
      expect(postgresNode).toBeDefined();
      expect(setNode).toBeDefined();
    });
   });

  describe('Tool Usage Patterns', () => {
    it('should handle multiple independent tools', async () => {
      const script = `
        const tool1 = n8n.newTool({ name: 'tool_one' });
        const result1 = n8n.code(tool1.input, { jsCode: 'return { tool: 1 }' });
        
        const tool2 = n8n.newTool({ name: 'tool_two' });
        const result2 = n8n.code(tool2.input, { jsCode: 'return { tool: 2 }' });
        
        const tool3 = n8n.newTool({ name: 'tool_three' });
        const result3 = n8n.code(tool3.input, { jsCode: 'return { tool: 3 }' });

        n8n.chatAgent({ tools: [tool1, tool2, tool3] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Multiple independent tools');

      // Should create 3 code tools (single-node tools) + agent setup
      const codeTools = result.nodes.filter(n => n.type === 'n8n-nodes-base.codeTool');
      expect(codeTools).toHaveLength(3);
      
      // Verify each tool has correct parameters
      expect(codeTools[0].parameters.jsCode).toContain('return { tool: 1 }');
      expect(codeTools[1].parameters.jsCode).toContain('return { tool: 2 }');
      expect(codeTools[2].parameters.jsCode).toContain('return { tool: 3 }');
      
      // All tools should connect to agent
      const agentNode = findAgentNode(result);
      expect(agentNode).toBeDefined();
      
      const toolConnections = findToolConnections(result, agentNode!.name);
      expect(toolConnections).toHaveLength(3);
    });

    it('should handle tool with separate external workflow', async () => {
      const script = `
        const configTool = n8n.newTool({
          name: 'config_lookup',
          description: 'Look up configuration values'
        });
        
        const lookup = n8n.code(configTool.input, {
          jsCode: \`
            // This would reference the config data in real implementation
            const key = $input.item.json.key;
            return { value: 'config_value_for_' + key };
          \`
        });

        // Create chat agent with the tool
        const chatAgent = n8n.chatAgent({ tools: [configTool] });
        
        // Separate workflow branch - HTTP request is not connected to the tool
        // In real scenario, this would be connected from the trigger or another source
        const webhook = n8n.webhook({ path: '/config-webhook' });
        const configData = n8n.httpRequest(webhook, { url: 'https://api.example.com/config' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Tool with external reference');

      // Should have HTTP request outside tool + code tool + agent setup
      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode).toBeDefined();
      expect(httpNode?.parameters.url).toBe('https://api.example.com/config');
      
      // Tool should be codeTool (single node)
      const codeTool = result.nodes.find(n => n.type === 'n8n-nodes-base.codeTool');
      expect(codeTool).toBeDefined();
      expect(codeTool?.parameters.jsCode).toContain('config_value_for_');
      
      // Should have webhook and chat trigger as separate entry points
      const webhookNode = result.nodes.find(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhookNode).toBeDefined();
      
      const chatTriggerNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.chatTrigger');
      expect(chatTriggerNode).toBeDefined();
      
      // HTTP request should be connected from webhook
      const webhookConnections = result.connections[webhookNode!.name]?.main?.[0];
      expect(webhookConnections).toBeDefined();
      expect(webhookConnections.some((conn: any) => conn.node === httpNode?.name)).toBe(true);
    });

    it('should track all nodes belonging to a multi-node tool', async () => {
      const script = `
        const complexTool = n8n.newTool({
          name: 'data_enrichment',
          description: 'Enrich data from multiple sources'
        });
        
        // Branch 1: API enrichment
        const apiData = n8n.httpRequest(complexTool.input, {
          url: n8n.Expression('https://api1.example.com/enrich/{{$json.id}}')
        });
        
        // Branch 2: Database enrichment
        const dbData = n8n.postgres.database.query(complexTool.input, {
          query: n8n.Expression('SELECT * FROM enrichment WHERE id = {{$json.id}}')
        });
        
        // Combine branches
        const combined = n8n.merge([apiData, dbData], { mode: 'combine' });
        
        // Final processing
        const enriched = n8n.code(combined, {
          jsCode: \`
            const api = items[0].json;
            const db = items[1].json;
            return { ...api, ...db, enriched: true };
          \`
        });

        n8n.chatAgent({ tools: [complexTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Complex tool tracking');

      // Should create toolWorkflow for multi-node tool
      const toolNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolNode).toBeDefined();
      expect(toolNode?.parameters.name).toBe('data_enrichment');
      expect(toolNode?.parameters.description).toBe('Enrich data from multiple sources');
      
      const subWorkflow = JSON.parse(toolNode?.parameters.workflowJson || '{}');
      
      // Should track parallel branch nodes: ExecuteWorkflowTrigger + HTTP + Postgres
      // Note: Merge and Code are created outside tool context since they use tool outputs
      expect(subWorkflow.nodes).toHaveLength(3);
      
      // First node should be ExecuteWorkflowTrigger
      expect(subWorkflow.nodes[0].type).toBe('@n8n/n8n-nodes-langchain.executeWorkflowTrigger');
      expect(subWorkflow.nodes[0].name).toBe('ExecuteWorkflowTrigger');
      
      // Verify parallel branches from ExecuteWorkflowTrigger
      const executeConnections = subWorkflow.connections.ExecuteWorkflowTrigger?.main?.[0];
      expect(executeConnections).toHaveLength(2); // Connected to both HTTP and Postgres
      
      // Both HTTP and Postgres should exist in the tool workflow
      const httpNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.httpRequest');
      const postgresNode = subWorkflow.nodes.find((n: any) => n.type === 'n8n-nodes-base.postgres');
      expect(httpNode).toBeDefined();
      expect(postgresNode).toBeDefined();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty tool (no nodes after input)', async () => {
      const script = `
        const emptyTool = n8n.newTool({ name: 'empty_tool' });
        n8n.chatAgent({ tools: [emptyTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Empty tool');

      // Empty tool should not create any tool node
      const toolNodes = findToolNodes(result);
      expect(toolNodes).toHaveLength(0);
      
      // Should still have agent setup
      const agentNode = findAgentNode(result);
      expect(agentNode).toBeDefined();
    });

    it('should handle tool.input used multiple times', async () => {
      const script = `
        const multiStartTool = n8n.newTool({ name: 'multi_start' });
        
        const path1 = n8n.set(multiStartTool.input, { values: { path: 1 } });
        const path2 = n8n.set(multiStartTool.input, { values: { path: 2 } });
        const path3 = n8n.set(multiStartTool.input, { values: { path: 3 } });
        
        const combined = n8n.merge([path1, path2, path3]);
        
        n8n.chatAgent({ tools: [multiStartTool] });
      `;

      const result = await mapper.mapToWorkflow(script, 'Tool with multiple starts');

      // Multi-node tool should create toolWorkflow
      const toolNode = result.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(toolNode).toBeDefined();
      
      const subWorkflow = JSON.parse(toolNode?.parameters.workflowJson || '{}');
      
      // Should create parallel paths from ExecuteWorkflowTrigger
      const executeNode = subWorkflow.nodes.find((n: any) => n.type === '@n8n/n8n-nodes-langchain.executeWorkflowTrigger');
      expect(executeNode).toBeDefined();
      expect(executeNode?.name).toBe('ExecuteWorkflowTrigger');
      expect(subWorkflow.connections.ExecuteWorkflowTrigger?.main?.[0]).toHaveLength(3);
      
      // The merge node is created outside tool context (using tool outputs)
      // So we should have 4 nodes: ExecuteWorkflowTrigger + 3 Set nodes
      expect(subWorkflow.nodes).toHaveLength(4);
    });
  });
});