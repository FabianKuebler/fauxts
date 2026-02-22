import React from 'react';
import { renderToString } from 'react-dom/server';

interface PageProps {
  deployAvailable: boolean;
}

function Page({ deployAvailable }: PageProps) {
  return (
    <html lang="en" data-theme="winter">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>faux.ts — n8n Workflow Generator</title>
        <link
          href="https://cdn.jsdelivr.net/npm/daisyui@5"
          rel="stylesheet"
          type="text/css"
        />
        <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
        <link rel="stylesheet" href="/public/styles.css" />
        <script src="https://cdn.jsdelivr.net/npm/@webcomponents/webcomponentsjs@2.0.0/webcomponents-loader.js" />
        <script src="https://www.unpkg.com/lit@2.0.0-rc.2/polyfill-support.js" />
        <script
          type="module"
          src="https://cdn.jsdelivr.net/npm/@n8n_io/n8n-demo-component/n8n-demo.bundled.js"
        />
      </head>
      <body className="min-h-screen bg-base-200">
        {/* Settings Modal Overlay */}
        <dialog id="settings-modal" className="modal">
          <div className="modal-box">
            <form method="dialog">
              <button className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2">✕</button>
            </form>
            <h3 className="font-bold text-lg mb-4">Settings</h3>

            <div className="space-y-6">
              {/* Node Classification */}
              <div>
                <h4 className="font-semibold text-sm mb-3">Node Classification</h4>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-base-content/60">Reasoning</span>
                  <div className="join">
                    {(['none', 'low', 'medium', 'high'] as const).map(level => (
                      <input
                        key={`cls-r-${level}`}
                        className="join-item btn btn-xs"
                        type="radio"
                        name="cls-reasoning"
                        aria-label={level}
                        data-setting="cls_reasoning"
                        data-value={level}
                        defaultChecked={level === 'low'}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="divider my-0" />

              {/* Code Generation */}
              <div>
                <h4 className="font-semibold text-sm mb-3">Code Generation</h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-base-content/60">Reasoning</span>
                    <div className="join">
                      {(['none', 'low', 'medium', 'high'] as const).map(level => (
                        <input
                          key={`gen-r-${level}`}
                          className="join-item btn btn-xs"
                          type="radio"
                          name="gen-reasoning"
                          aria-label={level}
                          data-setting="gen_reasoning"
                          data-value={level}
                          defaultChecked={level === 'low'}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-base-content/60">Verbosity</span>
                    <div className="join">
                      {(['none', 'low', 'medium', 'high'] as const).map(level => (
                        <input
                          key={`gen-v-${level}`}
                          className="join-item btn btn-xs"
                          type="radio"
                          name="gen-verbosity"
                          aria-label={level}
                          data-setting="gen_verbosity"
                          data-value={level}
                          defaultChecked={level === 'low'}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button>close</button>
          </form>
        </dialog>

        {/* Input View */}
        <div id="input-view" className="hero min-h-screen">
          <div className="hero-content text-center w-full px-4">
            <div className="max-w-3xl w-full relative">
              {/* Settings gear button */}
              <button
                id="btn-settings"
                type="button"
                className="btn btn-ghost btn-sm btn-circle absolute -right-1 top-1 text-base-content/40 hover:text-base-content/70"
                aria-label="Settings"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                  <path fillRule="evenodd" d="M7.84 1.804A1 1 0 0 1 8.82 1h2.36a1 1 0 0 1 .98.804l.331 1.652a6.993 6.993 0 0 1 1.929 1.115l1.598-.54a1 1 0 0 1 1.186.447l1.18 2.044a1 1 0 0 1-.205 1.251l-1.267 1.113a7.047 7.047 0 0 1 0 2.228l1.267 1.113a1 1 0 0 1 .206 1.25l-1.18 2.045a1 1 0 0 1-1.187.447l-1.598-.54a6.993 6.993 0 0 1-1.929 1.115l-.33 1.652a1 1 0 0 1-.98.804H8.82a1 1 0 0 1-.98-.804l-.331-1.652a6.993 6.993 0 0 1-1.929-1.115l-1.598.54a1 1 0 0 1-1.186-.447l-1.18-2.044a1 1 0 0 1 .205-1.251l1.267-1.114a7.05 7.05 0 0 1 0-2.227L1.821 7.773a1 1 0 0 1-.206-1.25l1.18-2.045a1 1 0 0 1 1.187-.447l1.598.54A6.992 6.992 0 0 1 7.51 3.456l.33-1.652ZM10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" clipRule="evenodd" />
                </svg>
              </button>

              <h1 className="text-5xl font-bold">faux.ts</h1>
              <p className="py-4 text-base-content/60">
                Generate n8n workflows from natural language
              </p>

              <form id="generate-form" className="relative w-full">
                <textarea
                  id="query-input"
                  name="query"
                  className="textarea textarea-bordered w-full pr-14 resize-none text-base leading-relaxed"
                  placeholder="Describe your workflow..."
                  rows={4}
                  required
                  autoFocus
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm btn-circle absolute right-3 bottom-3"
                  aria-label="Generate"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path d="M3.105 2.288a.75.75 0 0 0-.826.95l1.414 4.926A1.5 1.5 0 0 0 5.135 9.25h6.115a.75.75 0 0 1 0 1.5H5.135a1.5 1.5 0 0 0-1.442 1.086l-1.414 4.926a.75.75 0 0 0 .826.95 28.897 28.897 0 0 0 15.293-7.155.75.75 0 0 0 0-1.114A28.897 28.897 0 0 0 3.105 2.288Z" />
                  </svg>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Result View (hidden initially) */}
        <div id="result-view" className="hidden max-w-4xl mx-auto p-6 space-y-4">

          {/* Query display */}
          <p id="query-display" className="text-base-content/50 text-sm italic">
            <span>💬 </span><span id="query-text" />
          </p>

          {/* Box 1: Node Selection */}
          <div id="box-classification" className="hidden card bg-base-100 shadow">
            <div className="card-body p-4 gap-0">
              {/* Header with spinner + status */}
              <div className="flex items-center gap-2">
                <span id="cls-spinner" className="loading loading-spinner loading-xs" />
                <span id="cls-check" className="hidden text-success text-sm">&#10003;</span>
                <span id="cls-status" className="text-sm font-medium text-base-content/60">Classifying nodes…</span>
              </div>

              {/* Collapsible: reasoning + node JSON */}
              <div id="cls-details" className="hidden mt-2">
                <div className="collapse collapse-arrow bg-base-200/50 rounded-lg">
                  <input type="checkbox" id="cls-toggle" />
                  <div className="collapse-title text-xs font-semibold uppercase tracking-wider text-base-content/40 min-h-0 py-2">
                    Reasoning
                  </div>
                  <div className="collapse-content space-y-3 text-sm">
                    <div id="cls-reasoning-wrap" className="hidden">
                      <pre className="overflow-auto max-h-48 whitespace-pre-wrap text-base-content/70"><code id="cls-thinking" /></pre>
                    </div>
                    <div id="cls-raw-wrap" className="hidden">
                      <div className="text-xs font-semibold uppercase tracking-wider text-base-content/40 mb-1">Node JSON</div>
                      <pre className="overflow-auto max-h-48 whitespace-pre-wrap text-base-content/70"><code id="cls-response" /></pre>
                    </div>
                  </div>
                </div>
              </div>

              {/* Selected nodes as pills */}
              <div id="cls-nodes" className="flex flex-wrap gap-2 mt-3" />
            </div>
          </div>

          {/* Box 2: TypeScript Generation */}
          <div id="box-codegen" className="hidden card bg-base-100 shadow">
            <div className="card-body p-4 gap-0">
              <div className="flex items-center gap-2">
                <span id="gen-spinner" className="loading loading-spinner loading-xs" />
                <span id="gen-check" className="hidden text-success text-sm">&#10003;</span>
                <span id="gen-status" className="text-sm font-medium text-base-content/60">Generating TypeScript…</span>
              </div>

              {/* Collapsible reasoning */}
              <div id="gen-details" className="hidden mt-2">
                <div className="collapse collapse-arrow bg-base-200/50 rounded-lg">
                  <input type="checkbox" id="gen-toggle" />
                  <div className="collapse-title text-xs font-semibold uppercase tracking-wider text-base-content/40 min-h-0 py-2">
                    Reasoning
                  </div>
                  <div className="collapse-content">
                    <pre className="overflow-auto max-h-48 whitespace-pre-wrap text-sm text-base-content/70"><code id="gen-thinking" /></pre>
                  </div>
                </div>
              </div>

              {/* Collapsible code */}
              <div id="gen-code-details" className="hidden mt-2">
                <div className="collapse collapse-arrow bg-base-200/50 rounded-lg">
                  <input type="checkbox" id="gen-code-toggle" />
                  <div className="collapse-title text-xs font-semibold uppercase tracking-wider text-base-content/40 min-h-0 py-2">
                    Code
                  </div>
                  <div className="collapse-content">
                    <pre id="gen-code-wrap" className="overflow-auto max-h-96 bg-base-200/40 rounded-lg p-3"><code id="gen-code" className="text-sm" /></pre>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Box 3: Workflow Preview */}
          <div id="box-workflow" className="hidden card bg-base-100 shadow">
            <div className="card-body p-4 gap-0">
              <div className="flex items-center gap-2">
                <span id="wf-spinner" className="loading loading-spinner loading-xs" />
                <span id="wf-check" className="hidden text-success text-sm">&#10003;</span>
                <span id="wf-status" className="text-sm font-medium text-base-content/60">Building workflow…</span>
              </div>
              <div id="wf-container" className="mt-3" />
            </div>
          </div>

          {/* Actions */}
          <div id="action-buttons" className="hidden flex flex-wrap gap-2">
            {deployAvailable && (
              <button id="btn-deploy" className="btn btn-outline btn-success btn-sm">
                Deploy to n8n
              </button>
            )}
            <button id="btn-download" className="btn btn-outline btn-sm">Download JSON</button>
            <button id="btn-copy" className="btn btn-outline btn-sm">Copy JSON</button>
            <button id="btn-new" className="btn btn-ghost btn-sm">New Query</button>
            <span id="action-feedback" className="self-center text-sm text-base-content/50" />
          </div>

          {/* Error */}
          <div id="error-container" className="hidden">
            <div role="alert" className="alert alert-error">
              <span id="error-text" />
            </div>
          </div>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `window.__CONFIG__ = ${JSON.stringify({ deployAvailable })};`,
          }}
        />
        <script src="/public/client.js" />
      </body>
    </html>
  );
}

export function renderPage(props: PageProps): string {
  return '<!DOCTYPE html>' + renderToString(<Page {...props} />);
}
