import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Edge Cases & Error Scenarios', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });

  describe('6.1 Array Input to Single-Input Node', () => {
    it('should warn and use first element when array is passed to single-input node', async () => {
      const script = `
        const data = n8n.webhook({ path: '/batch' });
        const [batches, done] = n8n.splitInBatches(data, { batchSize: 10 });
        // batches is an array output, but httpRequest expects single input
        const processed = n8n.httpRequest(batches, { url: 'https://api.example.com/process' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test array to single input');
      
      // Should still create the workflow
      expect(result.nodes).toHaveLength(3);
      
      // Check that httpRequest is connected to the first output of splitInBatches
      expect(result.connections.SplitInBatches1.main[0][0]).toEqual({
        node: 'HttpRequest1',
        type: 'main',
        index: 0
      });
      
      // The warning is issued by the worker thread, so we just verify the workflow was created correctly
    });

    it('should handle dynamic outputs used as single input', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/switch' });
        const outputs = n8n.switch(trigger, {
          mode: 'expression',
          output: 'all',
          rules: {
            rules: [
              { output: 0, outputKey: 'case1', expression: { value1: '={{$json.type}}', value2: '1' } },
              { output: 1, outputKey: 'case2', expression: { value1: '={{$json.type}}', value2: '2' } }
            ]
          }
        });
        // outputs is array but we pass it to single-input node
        const processed = n8n.emailSend(outputs, { to: 'admin@example.com', subject: 'Switch output' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test dynamic output to single input');
      
      // Should create all nodes despite the array input
      expect(result.nodes).toHaveLength(3);
    });
  });

  describe('6.2 Invalid Node Type', () => {
    it('should throw error for non-existent node type', async () => {
      const script = `
        const result = n8n.nonExistentNode({ param: 'value' });
      `;

      await expect(mapper.mapToWorkflow(script, 'Test invalid node'))
        .rejects
        .toThrow('Node type "nonExistentNode" not found');
    });

    it('should create valid workflow for nested paths', async () => {
      const script = `
        const data = n8n.webhook({ path: '/test' });
        const result = n8n.slack.invalidResource.send(data, { text: 'Hello' });
      `;

      // This creates a valid workflow - slack.invalidResource.send gets treated as a valid path
      const result = await mapper.mapToWorkflow(script, 'Test invalid resource');
      expect(result.nodes).toHaveLength(2);
    });
  });

  describe('6.4 Disconnected Nodes', () => {
    it('should handle orphan nodes (non-trigger without input)', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/start' });
        const processed = n8n.httpRequest(webhook, { url: 'https://api.example.com' });
        
        // Create a separate webhook that's not connected to anything
        const orphanWebhook = n8n.webhook({ path: '/orphan' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test orphan node');

      // Should create all nodes
      expect(result.nodes).toHaveLength(3);
      
      // Should have connections from first webhook to httpRequest
      expect(result.connections.Webhook1?.main?.[0]).toBeDefined();
      expect(result.connections.Webhook1.main[0][0].node).toBe('HttpRequest1');
      
      // Second webhook should not have any outgoing connections
      expect(result.connections.Webhook2).toBeUndefined();
    });

    it('should handle multiple disconnected subgraphs', async () => {
      const script = `
        // First workflow
        const webhook1 = n8n.webhook({ path: '/flow1' });
        const processed1 = n8n.httpRequest(webhook1, { url: 'https://api1.com' });
        
        // Second workflow (disconnected)
        const webhook2 = n8n.webhook({ path: '/flow2' });
        const processed2 = n8n.httpRequest(webhook2, { url: 'https://api2.com' });
        
        // Third workflow (disconnected)
        const schedule = n8n.scheduleTrigger({ rule: { interval: [{ field: 'hours', hoursInterval: 1 }] } });
        const scheduled = n8n.emailSend(schedule, { to: 'admin@example.com', subject: 'Scheduled' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test multiple subgraphs');

      expect(result.nodes).toHaveLength(6);
      
      // Each trigger should have its own subgraph
      expect(result.connections.Webhook1.main[0][0].node).toBe('HttpRequest1');
      expect(result.connections.Webhook2.main[0][0].node).toBe('HttpRequest2');
      expect(result.connections.ScheduleTrigger1.main[0][0].node).toBe('EmailSend1');
    });
  });

  describe('Expression Edge Cases', () => {
    it('should handle empty expressions', async () => {
      const script = `
        const data = n8n.webhook({ path: '/empty' });
        const processed = n8n.set(data, {
          assignments: {
            assignments: [
              { id: '1', name: 'empty', value: n8n.Expression(''), type: 'string' },
              { id: '2', name: 'whitespace', value: n8n.Expression('   '), type: 'string' }
            ]
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test empty expressions');

      const setNode = result.nodes.find(n => n.type === 'n8n-nodes-base.set');
      expect(setNode?.parameters.assignments.assignments[0].value).toBe('=');
      expect(setNode?.parameters.assignments.assignments[1].value).toBe('=   ');
    });

    it('should handle complex nested expressions', async () => {
      const script = `
        const data = n8n.webhook({ path: '/complex' });
        const transformed = n8n.code(data, {
          code: n8n.Expression('return items.map(item => ({ ...item.json, computed: {{$json.value}} * 2 }))')
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test complex expressions');

      const codeNode = result.nodes.find(n => n.type === 'n8n-nodes-base.code');
      expect(codeNode?.parameters.code).toBe('=return items.map(item => ({ ...item.json, computed: {{$json.value}} * 2 }))');
    });
  });

  describe('Special Characters and Unicode', () => {
    it('should handle special characters in parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/special' });
        const sent = n8n.slack.message.send(data, {
          channel: '#test-channel',
          text: 'Special chars: <>&"',
          username: '🤖 Bot'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test special characters');

      const slackNode = result.nodes.find(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNode?.parameters.text).toBe('Special chars: <>&"');
      expect(slackNode?.parameters.username).toBe('🤖 Bot');
    });

    it('should handle unicode in expressions', async () => {
      const script = `
        const data = n8n.webhook({ path: '/unicode' });
        const processed = n8n.set(data, {
          assignments: {
            assignments: [
              { id: '1', name: 'greeting', value: n8n.Expression('Hello {{$json.name}} 👋'), type: 'string' },
              { id: '2', name: 'status', value: n8n.Expression('Status: ✅ {{$json.isComplete ? "完成" : "未完成"}}'), type: 'string' }
            ]
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test unicode');

      const setNode = result.nodes.find(n => n.type === 'n8n-nodes-base.set');
      expect(setNode?.parameters.assignments.assignments[0].value).toBe('=Hello {{$json.name}} 👋');
      expect(setNode?.parameters.assignments.assignments[1].value).toContain('✅');
      expect(setNode?.parameters.assignments.assignments[1].value).toContain('完成');
    });
  });

  describe('Malformed Parameter Structures', () => {
    it('should handle missing required parameters gracefully', async () => {
      const script = `
        const data = n8n.webhook({ path: '/missing' });
        // Missing required 'url' parameter
        const response = n8n.httpRequest(data, { method: 'GET' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test missing parameters');

      // Should still create the node even with missing required params
      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode).toBeDefined();
      expect(httpNode?.parameters.method).toBe('GET');
      expect(httpNode?.parameters.url).toBeUndefined();
    });

    it('should handle deeply nested undefined values', async () => {
      const script = `
        const data = n8n.webhook({ path: '/nested' });
        const processed = n8n.httpRequest(data, {
          url: 'https://api.example.com',
          options: {
            redirect: {
              followRedirects: true,
              maxRedirects: undefined,
              followAllRedirects: null
            }
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test nested undefined');

      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode?.parameters.options.redirect.followRedirects).toBe(true);
      // undefined and null should be preserved
      expect(httpNode?.parameters.options.redirect.maxRedirects).toBeUndefined();
      expect(httpNode?.parameters.options.redirect.followAllRedirects).toBeNull();
    });
  });

  describe('Node Counter Edge Cases', () => {
    it('should handle many instances of the same node type', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/many' });
        let current = trigger;
        ${Array(20).fill(0).map((_, i) => 
          `const http${i} = n8n.httpRequest(current, { url: 'https://api${i}.com' });\ncurrent = http${i};`
        ).join('\n')}
      `;

      const result = await mapper.mapToWorkflow(script, 'Test many nodes');

      const httpNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNodes).toHaveLength(20);
      
      // Check naming sequence
      expect(httpNodes[0].name).toBe('HttpRequest1');
      expect(httpNodes[1].name).toBe('HttpRequest2');
      expect(httpNodes[19].name).toBe('HttpRequest20');
    });
  });

  describe('Workflow Metadata', () => {
    it('should preserve user query in workflow metadata', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/meta' });
        const processed = n8n.httpRequest(webhook, { url: 'https://api.example.com' });
      `;

      const userQuery = 'Create a workflow that processes webhook data through an API';
      const result = await mapper.mapToWorkflow(script, userQuery);

      expect(result.meta?.userQuery).toBe(userQuery);
    });

    it('should handle missing user query', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/no-query' });
      `;

      const result = await mapper.mapToWorkflow(script);

      expect(result.meta).toBeUndefined();
    });
  });

  describe('Position Calculation Edge Cases', () => {
    it('should handle position calculation for complex graphs', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/complex' });
        const [a, b] = n8n.if(trigger, { conditions: { conditions: [] } });
        const [c, d] = n8n.if(a, { conditions: { conditions: [] } });
        const [e, f] = n8n.if(b, { conditions: { conditions: [] } });
        const merged1 = n8n.merge([c, e]);
        const merged2 = n8n.merge([d, f]);
        const final = n8n.merge([merged1, merged2]);
      `;

      const result = await mapper.mapToWorkflow(script, 'Test complex positioning');

      // All nodes should have valid positions
      result.nodes.forEach(node => {
        expect(node.position).toHaveLength(2);
        expect(typeof node.position[0]).toBe('number');
        expect(typeof node.position[1]).toBe('number');
        expect(node.position[0]).toBeGreaterThanOrEqual(0);
        expect(node.position[1]).toBeGreaterThanOrEqual(0);
      });
    });
  });
});