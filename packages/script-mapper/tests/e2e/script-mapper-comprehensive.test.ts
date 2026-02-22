import { ScriptMapper } from '../../src';
import type { WorkflowJSON } from '../../src/types';
import path from 'path';
import fs from 'fs';

describe('ScriptMapper - Comprehensive Tests', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });

  describe('Core Functionality', () => {
    it('should create a simple linear workflow', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test' });
        const response = n8n.respondToWebhook(webhook, { 
          respondWith: 'json',
          responseData: '{"success": true}'
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(2);
      expect(workflow.nodes[0]).toMatchObject({
        name: 'Webhook1',
        type: 'n8n-nodes-base.webhook',
        parameters: { path: '/test' }
      });
      expect(workflow.nodes[1]).toMatchObject({
        name: 'RespondToWebhook1',
        type: 'n8n-nodes-base.respondToWebhook',
        parameters: {
          respondWith: 'json',
          responseData: '{"success": true}'
        }
      });
      expect(workflow.connections.Webhook1.main[0][0]).toEqual({
        node: 'RespondToWebhook1',
        type: 'main',
        index: 0
      });
    });

    it('should handle trigger nodes without inputs', async () => {
      const script = `
        const schedule = n8n.scheduleTrigger({ 
          rule: { interval: [{ field: 'minutes', minutesInterval: 5 }] }
        });
        const log = n8n.code(schedule, { 
          code: 'console.log("Scheduled task");' 
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes[0]).toMatchObject({
        name: 'ScheduleTrigger1',
        type: 'n8n-nodes-base.scheduleTrigger',
        parameters: {
          rule: { interval: [{ field: 'minutes', minutesInterval: 5 }] }
        }
      });
      expect(workflow.connections.ScheduleTrigger1).toBeDefined();
    });

    it('should handle expression parameters correctly', async () => {
      const script = `
        const data = n8n.webhook({ path: '/user' });
        const enriched = n8n.set(data, {
          values: {
            string: [
              { 
                name: 'fullName',
                value: n8n.Expression('{{$json.firstName}} {{$json.lastName}}')
              },
              {
                name: 'timestamp',
                value: n8n.Expression('{{$now}}')
              }
            ]
          }
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      const setNode = workflow.nodes[1];
      expect(setNode.parameters.values.string[0].value).toBe('={{$json.firstName}} {{$json.lastName}}');
      expect(setNode.parameters.values.string[1].value).toBe('={{$now}}');
    });

    it('should handle node chaining with multiple steps', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/chain' });
        const step1 = n8n.code(trigger, { code: 'return items;' });
        const step2 = n8n.dateTime(step1, { operation: 'formatDate' });
        const step3 = n8n.filter(step2, { 
          conditions: {
            conditions: [{
              leftValue: n8n.Expression('{{$json.status}}'),
              rightValue: 'active',
              operator: { type: 'string', operation: 'equals' }
            }]
          }
        });
        const step4 = n8n.aggregate(step3, { 
          fieldsToAggregate: [{ fieldToAggregate: 'amount' }] 
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(5);
      
      // Check chain connections
      expect(workflow.connections.Webhook1.main[0][0].node).toBe('Code1');
      expect(workflow.connections.Code1.main[0][0].node).toBe('DateTime1');
      expect(workflow.connections.DateTime1.main[0][0].node).toBe('Filter1');
      expect(workflow.connections.Filter1.main[0][0].node).toBe('Aggregate1');
    });

    it('should handle nodes with resources and operations', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/slack-test' });
        const message = n8n.slack.message.send(webhook, {
          channel: '#general',
          text: 'Test message'
        });
        const userInfo = n8n.slack.user.info(message, {
          user: n8n.Expression('{{$json.user_id}}')
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes[1]).toMatchObject({
        name: 'Slack1',
        type: 'n8n-nodes-base.slack',
        parameters: {
          resource: 'message',
          operation: 'send',
          channel: '#general',
          text: 'Test message'
        }
      });

      expect(workflow.nodes[2]).toMatchObject({
        name: 'Slack2',
        type: 'n8n-nodes-base.slack',
        parameters: {
          resource: 'user',
          operation: 'info',
          user: '={{$json.user_id}}'
        }
      });
    });

    it('should generate unique node names for multiple instances', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/multi' });
        const http1 = n8n.httpRequest(trigger, { url: 'https://api1.com', method: 'GET' });
        const http2 = n8n.httpRequest(trigger, { url: 'https://api2.com', method: 'GET' });
        const http3 = n8n.httpRequest(http1, { url: 'https://api3.com', method: 'GET' });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      const nodeNames = workflow.nodes.map(n => n.name);
      expect(nodeNames).toContain('Webhook1');
      expect(nodeNames).toContain('HttpRequest1');
      expect(nodeNames).toContain('HttpRequest2');
      expect(nodeNames).toContain('HttpRequest3');
    });

    it('should preserve user query metadata', async () => {
      const script = `const webhook = n8n.webhook({ path: '/test' });`;
      const userQuery = 'Create a webhook that listens on /test';

      const workflow = await mapper.mapToWorkflow(script, userQuery);

      expect(workflow.meta?.userQuery).toBe(userQuery);
    });
  });

  describe('Multi-Output Nodes', () => {
    it('should handle IF nodes with true/false branches', async () => {
      const script = `
        const input = n8n.webhook({ path: '/data' });
        const [trueBranch, falseBranch] = n8n.if(input, {
          conditions: {
            conditions: [{
              leftValue: n8n.Expression('{{$json.score}}'),
              rightValue: 80,
              operator: { type: 'number', operation: 'gte' }
            }],
            combinator: 'and'
          }
        });
        const passAction = n8n.slack.message.send(trueBranch, { 
          channel: '#passed',
          text: 'Student passed!'
        });
        const failAction = n8n.emailSend(falseBranch, {
          toEmail: 'teacher@school.com',
          subject: 'Student needs help',
          text: 'Please help this student'
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(4);
      expect(workflow.connections.If1.main).toHaveLength(2);
      expect(workflow.connections.If1.main[0][0]).toEqual({
        node: 'Slack1',
        type: 'main',
        index: 0
      });
      expect(workflow.connections.If1.main[1][0]).toEqual({
        node: 'EmailSend1',
        type: 'main',
        index: 0
      });
    });

    it('should handle Switch nodes with multiple cases', async () => {
      const script = `
        const data = n8n.webhook({ path: '/process' });
        const [pending, approved, rejected, defaultCase] = n8n.switch(data, {
          dataType: 'string',
          value1: n8n.Expression('{{$json.status}}'),
          rules: {
            rules: [
              { value2: 'pending', output: 0 },
              { value2: 'approved', output: 1 },
              { value2: 'rejected', output: 2 }
            ]
          },
          fallbackOutput: 3
        });
        const pendingAction = n8n.wait(pending, { amount: 1, unit: 'hours' });
        const approvedAction = n8n.slack.message.send(approved, { channel: '#approved' });
        const rejectedAction = n8n.emailSend(rejected, { toEmail: 'admin@company.com', subject: 'Rejected', text: 'Status rejected' });
        const defaultAction = n8n.code(defaultCase, { code: 'throw new Error("Unknown status");' });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(6);
      expect(workflow.connections.Switch1.main).toHaveLength(4);
      expect(workflow.connections.Switch1.main[0][0].node).toBe('Wait1');
      expect(workflow.connections.Switch1.main[1][0].node).toBe('Slack1');
      expect(workflow.connections.Switch1.main[2][0].node).toBe('EmailSend1');
      expect(workflow.connections.Switch1.main[3][0].node).toBe('Code1');
    });

    it('should handle SplitInBatches with dynamic outputs', async () => {
      const script = `
        const data = n8n.webhook({ path: '/batch' });
        const batches = n8n.splitInBatches(data, { 
          batchSize: 10,
          options: {}
        });
        const processed = n8n.httpRequest(batches[0], {
          url: 'https://api.example.com/process',
          method: 'POST'
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes[1]).toMatchObject({
        name: 'SplitInBatches1',
        type: 'n8n-nodes-base.splitInBatches',
        parameters: { batchSize: 10, options: {} }
      });
      expect(workflow.connections.SplitInBatches1.main[0][0].node).toBe('HttpRequest1');
    });
  });

  describe('Multi-Input Nodes', () => {
    it('should handle Merge nodes with array inputs', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/merge' });
        const api1 = n8n.httpRequest(trigger, { url: 'https://api1.com', method: 'GET' });
        const api2 = n8n.httpRequest(trigger, { url: 'https://api2.com', method: 'GET' });
        const api3 = n8n.httpRequest(trigger, { url: 'https://api3.com', method: 'GET' });
        const merged = n8n.merge([api1, api2, api3], {
          mode: 'append'
        });
        const final = n8n.code(merged, { code: 'return items;' });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(6);
      expect(workflow.connections.HttpRequest1.main[0][0]).toEqual({
        node: 'Merge1',
        type: 'main',
        index: 0
      });
      expect(workflow.connections.HttpRequest2.main[0][0]).toEqual({
        node: 'Merge1',
        type: 'main',
        index: 1
      });
      expect(workflow.connections.HttpRequest3.main[0][0]).toEqual({
        node: 'Merge1',
        type: 'main',
        index: 2
      });
    });

    it('should handle Compare nodes with fixed tuple inputs', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/compare' });
        const dataset1 = n8n.httpRequest(trigger, { url: 'https://source1.com', method: 'GET' });
        const dataset2 = n8n.httpRequest(trigger, { url: 'https://source2.com', method: 'GET' });
        const compared = n8n.compareDatasets([dataset1, dataset2], {
          mergeByFields: { values: [{ field1: 'id', field2: 'id' }] },
          outputDataFrom: 'both',
          resolve: 'preferInput2'
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.connections.HttpRequest1.main[0][0]).toEqual({
        node: 'CompareDatasets1',
        type: 'main',
        index: 0
      });
      expect(workflow.connections.HttpRequest2.main[0][0]).toEqual({
        node: 'CompareDatasets1',
        type: 'main',
        index: 1
      });
    });
  });

  describe('Node Type Resolution', () => {
    it('should handle nodes with only operations (no resources)', async () => {
      const script = `
        const data = n8n.webhook({ path: '/jenkins' });
        const build = n8n.jenkins.buildJob(data, {
          job: 'my-job',
          params: { branch: 'main' }
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes[1]).toMatchObject({
        name: 'Jenkins1',
        type: 'n8n-nodes-base.jenkins',
        parameters: {
          operation: 'buildJob',
          job: 'my-job',
          params: { branch: 'main' }
        }
      });
    });

    it('should handle simple nodes without resources or operations', async () => {
      const script = `
        const data = n8n.webhook({ path: '/wait' });
        const waited = n8n.wait(data, {
          amount: 5,
          unit: 'seconds'
        });
        const noOp = n8n.noOp(waited);
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes[1]).toMatchObject({
        name: 'Wait1',
        type: 'n8n-nodes-base.wait',
        parameters: { amount: 5, unit: 'seconds' }
      });
      expect(workflow.nodes[2]).toMatchObject({
        name: 'NoOp1',
        type: 'n8n-nodes-base.noOp'
      });
    });
  });

  describe('Node Positioning', () => {
    it('should use dagre auto-layout for complex workflows', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/complex' });
        const [pass, fail] = n8n.if(webhook, {
          conditions: { conditions: [{ 
            leftValue: n8n.Expression('{{$json.valid}}'),
            rightValue: true,
            operator: { type: 'boolean', operation: 'true' }
          }]}
        });
        const process1 = n8n.code(pass, { code: 'return items;' });
        const process2 = n8n.code(pass, { code: 'return items;' });
        const merged = n8n.merge([process1, process2]);
      `;

      const workflow = await mapper.mapToWorkflow(script);

      // All nodes should have positions
      workflow.nodes.forEach(node => {
        expect(node.position).toBeDefined();
        expect(node.position).toHaveLength(2);
        expect(typeof node.position[0]).toBe('number');
        expect(typeof node.position[1]).toBe('number');
      });
    });

    it('should handle linear workflow positioning', async () => {
      const script = `
        const n1 = n8n.webhook({ path: '/linear' });
        const n2 = n8n.code(n1, { code: '1' });
        const n3 = n8n.code(n2, { code: '2' });
        const n4 = n8n.code(n3, { code: '3' });
        const n5 = n8n.code(n4, { code: '4' });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      // Nodes should be positioned left to right
      for (let i = 1; i < workflow.nodes.length; i++) {
        const prevNode = workflow.nodes[i - 1];
        const currNode = workflow.nodes[i];
        expect(currNode.position[0]).toBeGreaterThan(prevNode.position[0]);
      }
    });
  });

  describe('Complex Workflows', () => {
    it('should handle a complete order processing workflow', async () => {
      const script = `
        // Receive order
        const order = n8n.webhook({ 
          path: '/order',
          httpMethod: 'POST',
          responseMode: 'responseNode',
          responseData: 'allEntries'
        });
        
        // Validate order
        const [valid, invalid] = n8n.if(order, {
          conditions: {
            conditions: [
              {
                leftValue: n8n.Expression('{{$json.items}}'),
                rightValue: '',
                operator: { type: 'array', operation: 'notEmpty' }
              },
              {
                leftValue: n8n.Expression('{{$json.customer.email}}'),
                rightValue: '',
                operator: { type: 'string', operation: 'notEmpty' }
              }
            ],
            combinator: 'and'
          }
        });
        
        // Process valid orders
        const enriched = n8n.code(valid, {
          code: \`
            const items = $input.all();
            return items.map(item => ({
              json: {
                ...item.json,
                processedAt: new Date().toISOString(),
                orderId: 'ORD-' + Math.random().toString(36).substr(2, 9)
              }
            }));
          \`
        });
        
        // Store in database
        const stored = n8n.postgres.insert(enriched, {
          table: 'orders',
          columns: 'orderId,customer,items,processedAt',
          returnFields: '*'
        });
        
        // Send confirmation email
        const emailSent = n8n.emailSend(stored, {
          toEmail: n8n.Expression('{{$json.customer.email}}'),
          subject: n8n.Expression('Order {{$json.orderId}} Confirmed'),
          text: n8n.Expression('Your order {{$json.orderId}} has been confirmed.')
        });
        
        // Post to Slack
        const slackNotified = n8n.slack.message.send(emailSent, {
          channel: '#orders',
          text: n8n.Expression('New order {{$json.orderId}} from {{$json.customer.name}}'),
          attachments: [{
            color: '#00ff00',
            fields: [
              {
                title: 'Amount',
                value: n8n.Expression('{{$json.total}}'),
                short: true
              }
            ]
          }]
        });
        
        // Handle invalid orders
        const invalidResponse = n8n.respondToWebhook(invalid, {
          respondWith: 'json',
          responseCode: 400,
          responseData: '{"error": "Invalid order data"}'
        });
        
        // Success response
        const successResponse = n8n.respondToWebhook(slackNotified, {
          respondWith: 'json',
          responseCode: 200,
          responseData: n8n.Expression('{"orderId": "{{$json.orderId}}", "status": "processed"}')
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      // Verify workflow structure
      expect(workflow.nodes).toHaveLength(8);
      
      // Check critical nodes
      const nodeTypes = workflow.nodes.map(n => n.type);
      expect(nodeTypes).toContain('n8n-nodes-base.webhook');
      expect(nodeTypes).toContain('n8n-nodes-base.if');
      expect(nodeTypes).toContain('n8n-nodes-base.code');
      expect(nodeTypes).toContain('n8n-nodes-base.postgres');
      expect(nodeTypes).toContain('n8n-nodes-base.emailSend');
      expect(nodeTypes).toContain('n8n-nodes-base.slack');
      expect(nodeTypes).toContain('n8n-nodes-base.respondToWebhook');
      
      // Verify IF node branches
      expect(workflow.connections.If1.main).toHaveLength(2);
      
      // Verify response nodes are connected to correct branches
      const invalidResponseNode = workflow.nodes.find(n => n.name === 'RespondToWebhook1');
      const successResponseNode = workflow.nodes.find(n => n.name === 'RespondToWebhook2');
      expect(invalidResponseNode).toBeDefined();
      expect(successResponseNode).toBeDefined();
    });

    it('should handle parallel processing with merge', async () => {
      const script = `
        const data = n8n.webhook({ path: '/parallel' });
        
        // Split into three parallel processes
        const process1 = n8n.httpRequest(data, {
          url: 'https://api1.com/process',
          method: 'POST',
          body: n8n.Expression('{{$json}}')
        });
        
        const process2 = n8n.code(data, {
          code: 'return items.map(item => ({ json: { ...item.json, source: "process2" } }));'
        });
        
        const process3 = n8n.redis.set(data, {
          key: n8n.Expression('cache:{{$json.id}}'),
          value: n8n.Expression('{{JSON.stringify($json)}}'),
          expire: true,
          ttl: 3600
        });
        
        // Wait for all to complete
        const allDone = n8n.merge([process1, process2, process3], {
          mode: 'multiplex',
          options: { clashHandling: 'preferLast' }
        });
        
        // Final processing
        const result = n8n.aggregate(allDone, {
          fieldsToAggregate: [
            { fieldToAggregate: 'value', aggregationFunction: 'sum' }
          ],
          groupBy: 'category',
          options: { outputFormat: 'singleItem' }
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);

      expect(workflow.nodes).toHaveLength(6);
      
      // Verify parallel connections
      expect(workflow.connections.Webhook1.main[0]).toHaveLength(3);
      
      // Verify merge inputs
      expect(workflow.connections.HttpRequest1.main[0][0].node).toBe('Merge1');
      expect(workflow.connections.Code1.main[0][0].node).toBe('Merge1');
      expect(workflow.connections.Redis1.main[0][0].node).toBe('Merge1');
      expect(workflow.connections.Redis1.main[0][0].index).toBe(2);
    });
  });

  describe('Error Handling', () => {
    it('should handle empty scripts gracefully', async () => {
      const script = '';
      const workflow = await mapper.mapToWorkflow(script);
      
      expect(workflow.nodes).toEqual([]);
      expect(workflow.connections).toEqual({});
    });

    it('should handle scripts with only comments', async () => {
      const script = `
        // This is a comment
        /* Multi-line
           comment */
      `;
      const workflow = await mapper.mapToWorkflow(script);
      
      expect(workflow.nodes).toEqual([]);
      expect(workflow.connections).toEqual({});
    });

    it('should throw on runtime errors in script', async () => {
      const script = `
        throw new Error('Test error');
      `;
      
      await expect(mapper.mapToWorkflow(script)).rejects.toThrow('Test error');
    });

    it('should handle undefined variables gracefully', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test' });
        const result = n8n.code(undefinedVar, { code: 'return items;' });
      `;
      
      await expect(mapper.mapToWorkflow(script)).rejects.toThrow();
    });
  });

  describe('Type Version Handling', () => {
    it('should use node version from type store if available', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test' });
        const message = n8n.slack.message.send(webhook, {
          channel: '#general',
          text: 'Test'
        });
      `;

      const workflow = await mapper.mapToWorkflow(script);
      
      // Node should have version from type store
      const slackNode = workflow.nodes.find(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNode?.typeVersion).toBe(2.3);
    });
  });
});

describe('createMapper Factory Function', () => {
  it('should create mapper with configuration', async () => {
    const mapper = new ScriptMapper({
      timeout: 5000
    });

    const script = `
      const webhook = n8n.webhook({ path: '/factory' });
    `;

    const workflow = await mapper.mapToWorkflow(script);
    expect(workflow.nodes).toHaveLength(1);
  });

  it('should respect timeout configuration', async () => {
    const mapper = new ScriptMapper({
      timeout: 100 // Very short timeout
    });

    const script = `
      // Infinite loop
      while(true) {}
    `;

    await expect(mapper.mapToWorkflow(script)).rejects.toThrow('Script execution timed out');
  });
});