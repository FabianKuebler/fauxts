import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Complex Workflow Scenarios', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  describe('7.1 Multi-Branch with Merge', () => {
    it('should handle complex multi-branch workflow with different shipping options', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/order' });
        const [premium, standard] = n8n.if(webhook, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.tier}}',
              rightValue: 'premium',
              operator: { type: 'string', operation: 'equals', singleValue: true }
            }]
          }
        });
        
        // Premium path - express shipping
        const premiumValidated = n8n.code(premium, {
          code: 'return items.map(item => ({ ...item.json, shippingMethod: "express" }))'
        });
        const premiumShipped = n8n.httpRequest(premiumValidated, { 
          url: 'https://api.fedex.com/ship',
          method: 'POST',
          body: {
            priority: 'overnight',
            service: 'express'
          }
        });
        const premiumNotified = n8n.slack.message.send(premiumShipped, { 
          channel: '#premium-orders',
          text: n8n.Expression('Premium order {{$json.orderId}} shipped via FedEx Express')
        });
        
        // Standard path - ground shipping
        const standardValidated = n8n.code(standard, {
          code: 'return items.map(item => ({ ...item.json, shippingMethod: "ground" }))'
        });
        const standardShipped = n8n.httpRequest(standardValidated, { 
          url: 'https://api.usps.com/ship',
          method: 'POST',
          body: {
            service: 'ground',
            delivery: 'standard'
          }
        });
        const standardNotified = n8n.emailSend(standardShipped, { 
          to: n8n.Expression('{{$json.customerEmail}}'),
          subject: 'Your order has been shipped',
          text: n8n.Expression('Order {{$json.orderId}} shipped via USPS Ground')
        });
        
        // Merge both paths and log
        const completed = n8n.merge([premiumNotified, standardNotified]);
        const logged = n8n.postgres.database.insert(completed, { 
          table: 'shipments',
          columns: 'orderId,shippingMethod,trackingNumber,shippedAt'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Multi-branch shipping workflow');

      // Verify structure
      expect(result.nodes).toHaveLength(10);
      
      // Check IF node branches
      expect(result.connections.If1.main).toHaveLength(2);
      
      // Check premium path
      expect(result.connections.If1.main[0][0].node).toBe('Code1');
      expect(result.connections.Code1.main[0][0].node).toBe('HttpRequest1');
      expect(result.connections.HttpRequest1.main[0][0].node).toBe('Slack1');
      
      // Check standard path
      expect(result.connections.If1.main[1][0].node).toBe('Code2');
      expect(result.connections.Code2.main[0][0].node).toBe('HttpRequest2');
      expect(result.connections.HttpRequest2.main[0][0].node).toBe('EmailSend1');
      
      // Check merge
      expect(result.connections.Slack1.main[0][0].node).toBe('Merge1');
      expect(result.connections.EmailSend1.main[0][0].node).toBe('Merge1');
      expect(result.connections.Merge1.main[0][0].node).toBe('Postgres1');
    });
  });

  describe('Complete Order Processing Workflow', () => {
    it('should handle the complete order processing example from spec', async () => {
      const script = `
        // Receive order via webhook (trigger - no input)
        const order = n8n.webhook({ path: '/new-order', method: 'POST' });

        // Check if high-value order (single input, tuple output)
        const [highValue, normalValue] = n8n.if(order, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.amount}}',
              rightValue: 100,
              operator: { type: 'number', operation: 'greater', singleValue: true }
            }]
          }
        });

        // Process high-value orders
        const slackNotified = n8n.slack.message.send(highValue, {
          channel: '#high-value-orders',
          text: n8n.Expression('🎉 High value order: {{$json.amount}} from {{$json.customer.email}}')
        });
        const premiumStored = n8n.postgres.database.insert(slackNotified, {
          table: 'premium_orders',
          columns: n8n.Expression('{{Object.keys($json).join(",")}}')
        });

        // Process normal orders
        const normalStored = n8n.postgres.database.insert(normalValue, {
          table: 'orders',
          columns: n8n.Expression('{{Object.keys($json).join(",")}}')
        });

        // Merge both paths (dynamic inputs, single output)
        const processed = n8n.merge([premiumStored, normalStored]);

        // Send confirmation email to all customers
        const confirmed = n8n.emailSend(processed, {
          to: n8n.Expression('{{$json.customer.email}}'),
          subject: 'Order Confirmation',
          text: n8n.Expression('Thank you for your order of {{$json.amount}}. Order ID: {{$json.orderId}}')
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Complete order processing workflow');

      // Verify all nodes are created
      expect(result.nodes).toHaveLength(7);
      
      // Verify node types
      const nodeTypes = result.nodes.map(n => n.type);
      expect(nodeTypes).toContain('n8n-nodes-base.webhook');
      expect(nodeTypes).toContain('n8n-nodes-base.if');
      expect(nodeTypes).toContain('n8n-nodes-base.slack');
      expect(nodeTypes).toContain('n8n-nodes-base.postgres');
      expect(nodeTypes).toContain('n8n-nodes-base.merge');
      expect(nodeTypes).toContain('n8n-nodes-base.emailSend');
      
      // Verify the flow
      expect(result.connections.Webhook1.main[0][0].node).toBe('If1');
      expect(result.connections.If1.main[0][0].node).toBe('Slack1');
      expect(result.connections.If1.main[1][0].node).toBe('Postgres2');
      expect(result.connections.Merge1.main[0][0].node).toBe('EmailSend1');
    });
  });

  describe('API Data Enrichment Pipeline', () => {
    it('should handle complex data enrichment workflow', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/user-signup' });
        
        // Validate email format
        const [validEmail, invalidEmail] = n8n.if(webhook, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.email}}',
              rightValue: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
              operator: { type: 'string', operation: 'regex', singleValue: true }
            }]
          }
        });
        
        // For invalid emails, send error response
        const errorResponse = n8n.respondToWebhook(invalidEmail, {
          responseMode: 'lastNode',
          responseCode: 400,
          responseData: '{ "error": "Invalid email format" }'
        });
        
        // For valid emails, enrich data from multiple sources
        const geoData = n8n.httpRequest(validEmail, {
          url: n8n.Expression('https://api.ipgeolocation.io/ipgeo?ip={{$json.ipAddress}}'),
          method: 'GET'
        });
        
        const emailVerification = n8n.httpRequest(validEmail, {
          url: n8n.Expression('https://api.emailverify.io/verify?email={{$json.email}}'),
          method: 'GET'
        });
        
        const socialData = n8n.httpRequest(validEmail, {
          url: n8n.Expression('https://api.fullcontact.com/v3/person.enrich'),
          method: 'POST',
          body: { email: n8n.Expression('{{$json.email}}') }
        });
        
        // Merge all enrichment data
        const enriched = n8n.merge([geoData, emailVerification, socialData], {
          mode: 'mergeByPosition',
          options: {}
        });
        
        // Transform and combine data
        const combined = n8n.code(enriched, {
          code: \`
            const original = items[0].json;
            const geo = items[1].json;
            const emailCheck = items[2].json;
            const social = items[3].json;
            
            return [{
              json: {
                ...original,
                location: {
                  country: geo.country_name,
                  city: geo.city,
                  timezone: geo.time_zone
                },
                emailValid: emailCheck.deliverable,
                socialProfiles: social.socialProfiles || []
              }
            }];
          \`
        });
        
        // Store enriched user data
        const stored = n8n.postgres.database.insert(combined, {
          table: 'users',
          columns: 'email,name,location,emailValid,socialProfiles,createdAt'
        });
        
        // Send welcome email
        const welcomed = n8n.emailSend(stored, {
          to: n8n.Expression('{{$json.email}}'),
          subject: n8n.Expression('Welcome to our service, {{$json.name}}!'),
          html: n8n.Expression('<h1>Welcome {{$json.name}}!</h1><p>We are excited to have you from {{$json.location.city}}, {{$json.location.country}}!</p>')
        });
        
        // Send success response
        const successResponse = n8n.respondToWebhook(welcomed, {
          responseMode: 'lastNode',
          responseCode: 201,
          responseData: n8n.Expression('{ "message": "User created successfully", "userId": "{{$json.id}}" }')
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'API data enrichment pipeline');

      // Verify complex structure
      expect(result.nodes).toHaveLength(11);
      
      // Check parallel API calls
      const httpRequests = result.nodes.filter(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpRequests).toHaveLength(3);
      
      // All three API calls should come from the valid email branch
      expect(result.connections.If1.main[0]).toHaveLength(3);
    });
  });

  describe('Event-Driven Automation with Multiple Triggers', () => {
    it('should handle workflow with multiple entry points', async () => {
      const script = `
        // Multiple triggers for the same workflow
        const scheduledTrigger = n8n.scheduleTrigger({
          rule: { interval: [{ field: 'hours', hoursInterval: 6 }] }
        });
        
        const webhookTrigger = n8n.webhook({ 
          path: '/manual-trigger',
          method: 'POST'
        });
        
        const emailTrigger = n8n.emailReadImap({
          mailbox: 'INBOX',
          postProcessAction: 'move',
          moveToMailbox: 'Processed'
        });
        
        // Webhook returns dynamic outputs (array), so we need to handle it differently
        // Use only the first output from webhook for merging
        const triggered = n8n.merge([scheduledTrigger, webhookTrigger, emailTrigger], {
          mode: 'append'
        });
        
        // Add metadata about trigger source
        const tagged = n8n.code(triggered, {
          code: \`
            return items.map(item => ({
              json: {
                ...item.json,
                triggerSource: item.json.triggerSource || 'unknown',
                processedAt: new Date().toISOString()
              }
            }));
          \`
        });
        
        // Fetch current metrics
        const metrics = n8n.postgres.database.select(tagged, {
          table: 'system_metrics',
          returnAll: true,
          options: {}
        });
        
        // Analyze metrics
        const analyzed = n8n.code(metrics, {
          code: \`
            const thresholds = {
              cpu: 80,
              memory: 90,
              disk: 85
            };
            
            const alerts = items.filter(item => 
              item.json.cpu_usage > thresholds.cpu ||
              item.json.memory_usage > thresholds.memory ||
              item.json.disk_usage > thresholds.disk
            );
            
            return alerts.length > 0 ? alerts : [{ json: { status: 'all_good' } }];
          \`
        });
        
        // Check if alerts needed
        const [hasAlerts, noAlerts] = n8n.if(analyzed, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.status}}',
              rightValue: 'all_good',
              operator: { type: 'string', operation: 'notEquals', singleValue: true }
            }]
          }
        });
        
        // Send alerts
        const slackAlert = n8n.slack.message.send(hasAlerts, {
          channel: '#system-alerts',
          text: n8n.Expression('⚠️ System Alert: {{$json.alertType}} - {{$json.message}}'),
          attachments: [{
            color: 'danger',
            fields: [
              { title: 'CPU', value: n8n.Expression('{{$json.cpu_usage}}%'), short: true },
              { title: 'Memory', value: n8n.Expression('{{$json.memory_usage}}%'), short: true },
              { title: 'Disk', value: n8n.Expression('{{$json.disk_usage}}%'), short: true }
            ]
          }]
        });
        
        // Log all checks
        const logged = n8n.postgres.database.insert(noAlerts, {
          table: 'monitoring_log',
          columns: 'triggerSource,processedAt,status'
        });
        
        // Final merge
        const completed = n8n.merge([slackAlert, logged]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Event-driven automation');

      // Verify multiple triggers
      const triggers = result.nodes.filter(n => 
        n.type === 'n8n-nodes-base.scheduleTrigger' ||
        n.type === 'n8n-nodes-base.webhook' ||
        n.type === 'n8n-nodes-base.emailReadImap'
      );
      expect(triggers).toHaveLength(3);
      
      // All triggers should connect to the first merge
      expect(result.connections.ScheduleTrigger1.main[0][0].node).toBe('Merge1');
      expect(result.connections.Webhook1.main[0][0].node).toBe('Merge1');
      expect(result.connections.EmailReadImap1.main[0][0].node).toBe('Merge1');
    });
  });

  describe('Batch Processing with Error Handling', () => {
    it('should handle batch processing with retry logic', async () => {
      const script = `
        const data = n8n.webhook({ path: '/batch-import' });
        
        // Split into batches
        const [batches, done] = n8n.splitInBatches(data, {
          batchSize: 50,
          options: {}
        });
        
        // Process each batch
        const processed = n8n.httpRequest(batches, {
          url: 'https://api.example.com/batch-process',
          method: 'POST',
          body: n8n.Expression('{{$json}}'),
          options: {
            timeout: 30000
          }
        });
        
        // Check for errors
        const [success, failed] = n8n.if(processed, {
          conditions: {
            conditions: [{
              leftValue: '={{$response.statusCode}}',
              rightValue: 200,
              operator: { type: 'number', operation: 'equal', singleValue: true }
            }]
          }
        });
        
        // Store successful batches
        const stored = n8n.postgres.database.insert(success, {
          table: 'processed_records',
          columns: 'batchId,recordCount,processedAt'
        });
        
        // Wait before retry
        const delayed = n8n.wait(failed, {
          unit: 'seconds',
          amount: 5
        });
        
        // Retry failed batches
        const retried = n8n.httpRequest(delayed, {
          url: 'https://api.example.com/batch-process',
          method: 'POST',
          body: n8n.Expression('{{$json}}'),
          options: {
            timeout: 60000,
            retry: {
              maxRetries: 3,
              waitBetweenRetries: 2000
            }
          }
        });
        
        // Check retry results
        const [retrySuccess, retryFailed] = n8n.if(retried, {
          conditions: {
            conditions: [{
              leftValue: '={{$response.statusCode}}',
              rightValue: 200,
              operator: { type: 'number', operation: 'equal', singleValue: true }
            }]
          }
        });
        
        // Store retry successes
        const retryStored = n8n.postgres.database.insert(retrySuccess, {
          table: 'processed_records',
          columns: 'batchId,recordCount,processedAt,wasRetry'
        });
        
        // Log failures
        const errorLogged = n8n.postgres.database.insert(retryFailed, {
          table: 'failed_batches',
          columns: 'batchId,errorMessage,failedAt'
        });
        
        // Send summary when done
        const summary = n8n.code(done, {
          code: \`
            const stats = {
              totalBatches: items.length,
              totalRecords: items.reduce((sum, item) => sum + item.json.recordCount, 0),
              completedAt: new Date().toISOString()
            };
            return [{ json: stats }];
          \`
        });
        
        const notified = n8n.emailSend(summary, {
          to: 'admin@example.com',
          subject: 'Batch Processing Complete',
          text: n8n.Expression('Processed {{$json.totalBatches}} batches with {{$json.totalRecords}} total records')
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Batch processing with error handling');

      // Verify complex structure with retry logic
      expect(result.nodes.length).toBeGreaterThan(10);
      
      // Check split in batches outputs
      expect(result.connections.SplitInBatches1.main).toHaveLength(2);
      
      // Verify retry path exists
      const waitNode = result.nodes.find(n => n.type === 'n8n-nodes-base.wait');
      expect(waitNode).toBeDefined();
    });
  });

  describe('Type Version Handling', () => {
    it('should include typeVersion from type store when available', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/version-test' });
        const sent = n8n.slack.message.send(webhook, { 
          channel: '#general',
          text: 'Version test'
        });
        const requested = n8n.httpRequest(sent, {
          url: 'https://api.example.com'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test type versions');

      // Check that nodes have typeVersion if available in type store
      result.nodes.forEach(node => {
        if (node.type === 'n8n-nodes-base.webhook' || 
            node.type === 'n8n-nodes-base.slack' ||
            node.type === 'n8n-nodes-base.httpRequest') {
          expect(node.typeVersion).toBeDefined();
          expect(typeof node.typeVersion).toBe('number');
        }
      });
    });
  });

  describe('Workflow Positioning', () => {
    it('should use dagre layout for complex workflows', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/start' });
        
        // Fan out
        const path1 = n8n.httpRequest(trigger, { url: 'https://api1.com' });
        const path2 = n8n.httpRequest(trigger, { url: 'https://api2.com' });
        const path3 = n8n.httpRequest(trigger, { url: 'https://api3.com' });
        
        // Process each path
        const [high1, low1] = n8n.if(path1, { conditions: { conditions: [] } });
        const [high2, low2] = n8n.if(path2, { conditions: { conditions: [] } });
        const [high3, low3] = n8n.if(path3, { conditions: { conditions: [] } });
        
        // Merge highs and lows
        const highMerged = n8n.merge([high1, high2, high3]);
        const lowMerged = n8n.merge([low1, low2, low3]);
        
        // Final processing
        const final = n8n.merge([highMerged, lowMerged]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Complex layout test');

      // All nodes should have positions
      result.nodes.forEach(node => {
        expect(node.position).toBeDefined();
        expect(node.position).toHaveLength(2);
        expect(node.position[0]).toBeGreaterThanOrEqual(0);
        expect(node.position[1]).toBeGreaterThanOrEqual(0);
      });

      // Nodes should be reasonably spaced (not all at same position)
      const positions = result.nodes.map(n => `${n.position[0]},${n.position[1]}`);
      const uniquePositions = new Set(positions);
      expect(uniquePositions.size).toBe(result.nodes.length);
    });
  });
});