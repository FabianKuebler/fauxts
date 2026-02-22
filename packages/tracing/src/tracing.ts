// tracing.ts
import { writeFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawn } from 'child_process';


class TraceManager {
  private static instance: TraceManager;
  private traceFilePath: string | null = null;
  private traceData: any;
  private openInVSCode: boolean = false;

  private constructor() {
    // Initialize trace data with default values (but don't create file yet)
    this.traceData = { 
      name: 'default-trace',
      metadata: { 
        startTime: new Date().toISOString(),
        pid: process.pid 
      }
    };
  }

  static getInstance(): TraceManager {
    if (!TraceManager.instance) {
      TraceManager.instance = new TraceManager();
    }
    return TraceManager.instance;
  }

  private initializeTraceFile(): void {
    if (this.traceFilePath) return; // Already initialized
    
    // Create temp directory if it doesn't exist
    const tempDir = tmpdir();
    
    // Extract username from trace name if available (format: fauxts-web-username)
    let username = '';
    if (this.traceData.name && this.traceData.name.includes('-')) {
      const parts = this.traceData.name.split('-');
      if (parts.length > 3) {
        username = parts[parts.length - 1];
      }
    }
    
    // Generate unique filename with timestamp and optional username
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = username 
      ? `n8n-trace-${username}-${timestamp}-${process.pid}.log`
      : `n8n-trace-${timestamp}-${process.pid}.log`;
    this.traceFilePath = join(tempDir, filename);
    
    // Create the file with initial header
    let header = `=== N8N AI Assistant Trace Log ===
Started: ${new Date().toISOString()}
PID: ${process.pid}`;
    
    // Add user info if available in metadata
    if (this.traceData.metadata?.user) {
      header += `\nUser: ${this.traceData.metadata.user}`;
    }
    
    header += '\n=====================================\n\n';
    
    writeFileSync(this.traceFilePath, header);
    
    // Print the path to console
    console.log(`Trace file created at: ${this.traceFilePath}`);
    
    // Only open in VSCode if flag is enabled
    if (this.openInVSCode) {
      spawn('code', [this.traceFilePath], { stdio: 'ignore', detached: true }).unref();
    }
    
    // Log the initial trace data
    this.trace('TRACE_INIT', this.traceData);
  }

  trace(heading: string, content: string | object) {
    // Always ensure trace file is initialized
    if (!this.traceFilePath) {
      this.initializeTraceFile();
    }
    
    const timestamp = new Date().toISOString();
    const separator = '-'.repeat(50);
    
    // Format the content
    let formattedContent: string;
    if (typeof content === 'string') {
      formattedContent = content;
    } else {
      formattedContent = JSON.stringify(content, null, 2);
    }
    
    // Build the trace entry
    const entry = `${separator}
[${timestamp}] ${heading}
${separator}
${formattedContent}
\n`;
    
    // Always append to file
    appendFileSync(this.traceFilePath, entry);
  }

  // Compatibility methods
  init(name: string, metadataOrEnabled?: any | boolean, metadata?: any): void {
    // Handle overloaded parameters
    let openVSCode: boolean = false;
    let actualMetadata: any = undefined;
    
    if (typeof metadataOrEnabled === 'boolean') {
      // New signature: init(name, openInVSCode, metadata?)
      openVSCode = metadataOrEnabled;
      actualMetadata = metadata;
    } else {
      // Legacy signature: init(name, metadata?) - VSCode not opened by default
      actualMetadata = metadataOrEnabled;
      openVSCode = false;
    }
    
    // Update trace data
    this.traceData.name = name;
    if (actualMetadata) {
      this.traceData.metadata = { ...this.traceData.metadata, ...actualMetadata };
    }
    
    // Set whether to open in VSCode
    this.openInVSCode = openVSCode;
    
    // Always initialize trace file if not already done
    if (!this.traceFilePath) {
      this.initializeTraceFile();
    } else {
      // If already initialized, just log the update
      this.trace('TRACE_UPDATE', { name, metadata: actualMetadata });
    }
  }
}

export const traceManager = TraceManager.getInstance();