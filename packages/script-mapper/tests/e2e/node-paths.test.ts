import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Node Path Variations', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  describe('3.1 Simple Nodes', () => {
    it('should handle simple trigger nodes without resources', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test', method: 'GET' });
        const scheduled = n8n.scheduleTrigger({ 
          rule: { 
            interval: [{ field: 'hours', hoursInterval: 1 }] 
          } 
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test simple nodes');

      const webhookNode = result.nodes.find(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhookNode).toBeDefined();
      expect(webhookNode?.name).toBe('Webhook1');

      const scheduleNode = result.nodes.find(n => n.type === 'n8n-nodes-base.scheduleTrigger');
      expect(scheduleNode).toBeDefined();
      expect(scheduleNode?.name).toBe('ScheduleTrigger1');
    });

    it('should handle simple transformation nodes', async () => {
      const script = `
        const data = n8n.webhook({ path: '/data' });
        const sorted = n8n.sort(data, {
          type: 'simple',
          sortFieldsUi: {
            sortField: [
              { fieldName: 'date', order: 'descending' },
              { fieldName: 'name', order: 'ascending' }
            ]
          }
        });
        const limited = n8n.limit(sorted, { maxItems: 10 });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test simple transformation nodes');

      expect(result.nodes).toHaveLength(3);
      expect(result.nodes.map(n => n.type)).toContain('n8n-nodes-base.sort');
      expect(result.nodes.map(n => n.type)).toContain('n8n-nodes-base.limit');
    });
  });

  describe('3.2 Nodes with Operations Only', () => {
    it('should handle jenkins node with operations but no resources', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/deploy' });
        const jobTriggered = n8n.jenkins.job.trigger(trigger, { 
          job: 'frontend-build'
        });
        const jobCopied = n8n.jenkins.job.copy(trigger, { 
          source: 'frontend-build',
          name: 'frontend-build-copy'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test jenkins operations');

      const jenkinsNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.jenkins');
      expect(jenkinsNodes).toHaveLength(2);
      
      // Check that operations are properly set
      expect(jenkinsNodes[0].parameters).toMatchObject({
        resource: 'job',
        operation: 'trigger',
        job: 'frontend-build'
      });
      expect(jenkinsNodes[1].parameters).toMatchObject({
        resource: 'job',
        operation: 'copy',
        source: 'frontend-build',
        name: 'frontend-build-copy'
      });
    });
  });

  describe('3.3 Full Resource/Operation Path', () => {
    it('should handle slack with full resource/operation path', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/notification' });
        const messageSent = n8n.slack.message.send(webhook, { 
          channel: '#general',
          text: 'Hello from n8n!',
          attachments: []
        });
        const messageUpdated = n8n.slack.message.update(messageSent, {
          channel: '#general',
          ts: n8n.Expression('{{$json.ts}}'),
          text: 'Updated message!'
        });
        const channelCreated = n8n.slack.channel.create(webhook, {
          channel: 'new-channel',
          options: {}
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test full resource/operation paths');

      const slackNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNodes).toHaveLength(3);

      expect(slackNodes[0].parameters).toMatchObject({
        resource: 'message',
        operation: 'send'
      });
      expect(slackNodes[1].parameters).toMatchObject({
        resource: 'message',
        operation: 'update'
      });
      expect(slackNodes[2].parameters).toMatchObject({
        resource: 'channel',
        operation: 'create'
      });
    });

    it('should handle postgres with resource/operation paths', async () => {
      const script = `
        const data = n8n.webhook({ path: '/user' });
        const inserted = n8n.postgres.database.insert(data, {
          table: 'users',
          columns: 'id,name,email',
          options: {}
        });
        const selected = n8n.postgres.database.select(data, {
          table: 'users',
          returnAll: true,
          options: {}
        });
        const updated = n8n.postgres.database.update(inserted, {
          table: 'users',
          updateKey: 'id',
          columns: 'status,updated_at',
          options: {}
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test postgres operations');

      const pgNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.postgres');
      expect(pgNodes).toHaveLength(3);

      expect(pgNodes[0].parameters.operation).toBe('insert');
      expect(pgNodes[1].parameters.operation).toBe('select');
      expect(pgNodes[2].parameters.operation).toBe('update');
    });
  });

  describe('3.4 Special Control Flow Nodes', () => {
    it('should handle IF node with conditions', async () => {
      const script = `
        const input = n8n.webhook({ path: '/check' });
        const [yes, no] = n8n.if(input, { 
          conditions: {
            conditions: [{
              leftValue: '={{$json.score}}',
              rightValue: 80,
              operator: {
                type: 'number',
                operation: 'gte',
                singleValue: true
              }
            }],
            combinator: 'and'
          }
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test IF node');

      const ifNode = result.nodes.find(n => n.type === 'n8n-nodes-base.if');
      expect(ifNode).toBeDefined();
      expect(ifNode?.parameters.conditions.conditions).toHaveLength(1);
    });

    it('should handle SWITCH node with multiple cases', async () => {
      const script = `
        const input = n8n.webhook({ path: '/route' });
        const outputs = n8n.switch(input, {
          mode: 'expression',
          output: 'all',
          rules: {
            rules: [
              { 
                output: 0,
                outputKey: 'small',
                expression: {
                  value1: '={{$json.size}}',
                  value2: 'S'
                }
              },
              { 
                output: 1,
                outputKey: 'medium',
                expression: {
                  value1: '={{$json.size}}',
                  value2: 'M'
                }
              },
              { 
                output: 2,
                outputKey: 'large',
                expression: {
                  value1: '={{$json.size}}',
                  value2: 'L'
                }
              }
            ],
            fallbackOutput: 3
          }
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test SWITCH node');

      const switchNode = result.nodes.find(n => n.type === 'n8n-nodes-base.switch');
      expect(switchNode).toBeDefined();
      expect(switchNode?.parameters.rules.rules).toHaveLength(3);
      expect(switchNode?.parameters.rules.fallbackOutput).toBe(3);
    });

    it('should handle MERGE node variations', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/merge-test' });
        const path1 = n8n.httpRequest(webhook, { url: 'https://api1.example.com' });
        const path2 = n8n.httpRequest(webhook, { url: 'https://api2.example.com' });
        
        const mergedByPosition = n8n.merge([path1, path2], {
          mode: 'mergeByPosition'
        });
        
        const mergedByKey = n8n.merge([path1, path2], {
          mode: 'mergeByKey',
          mergeByKey: {
            key1: 'id',
            key2: 'id'
          },
          outputDataFrom: 'both',
          options: {
            clashHandling: 'preferInput2'
          }
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test MERGE node variations');

      const mergeNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.merge');
      expect(mergeNodes).toHaveLength(2);
      expect(mergeNodes[0].parameters.mode).toBe('mergeByPosition');
      expect(mergeNodes[1].parameters.mode).toBe('mergeByKey');
    });
  });

  describe('Node naming and ID generation', () => {
    it('should generate unique names for multiple instances of same node type', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/multi' });
        const req1 = n8n.httpRequest(webhook, { url: 'https://api1.com' });
        const req2 = n8n.httpRequest(req1, { url: 'https://api2.com' });
        const req3 = n8n.httpRequest(req2, { url: 'https://api3.com' });
        const slack1 = n8n.slack.message.send(req1, { channel: '#1', text: 'First' });
        const slack2 = n8n.slack.message.send(req2, { channel: '#2', text: 'Second' });
        const slack3 = n8n.slack.message.send(req3, { channel: '#3', text: 'Third' });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test unique node naming');

      const httpNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNodes.map(n => n.name)).toEqual(['HttpRequest1', 'HttpRequest2', 'HttpRequest3']);

      const slackNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNodes.map(n => n.name)).toEqual(['Slack1', 'Slack2', 'Slack3']);
    });

    it('should handle case transformation in node names', async () => {
      const script = `
        const trigger = n8n.emailReadImap({ mailbox: 'INBOX' });
        const split = n8n.splitInBatches(trigger, { batchSize: 5 });
        const compared = n8n.compareDatasets([trigger, trigger], { 
          fieldsToMatch: ['id'],
          options: {}
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test case transformation');

      // Check that camelCase names are properly transformed
      expect(result.nodes.map(n => n.name)).toContain('EmailReadImap1');
      expect(result.nodes.map(n => n.name)).toContain('SplitInBatches1');
      expect(result.nodes.map(n => n.name)).toContain('CompareDatasets1');
    });
  });
});