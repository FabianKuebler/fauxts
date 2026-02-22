import { spawn } from 'child_process';
import { writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export class FileService {
  public static async openWorkflowInVSCode(workflow: any): Promise<void> {
    const tempFilePath = join(tmpdir(), `n8n-workflow-${workflow.id}.json`);
    writeFileSync(tempFilePath, JSON.stringify(workflow, null, 2));

    spawn('code', [tempFilePath], {
      stdio: 'ignore',
      detached: true
    }).unref();
  }

  public static openUrlInBrowser(url: string): void {
    spawn('xdg-open', [url], {
      stdio: 'ignore',
      detached: true
    }).unref();
  }
}
