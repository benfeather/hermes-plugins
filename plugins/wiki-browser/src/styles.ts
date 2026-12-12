import { uiStyles } from '@hermes-plugins/ui'

/** The page's own stylesheet: the Webapp's compiled CSS holds only the utility classes its own source
 * uses. Rows and links follow the Webapp's list rows and chat links, preferring the redesigned shell's
 * tokens. */
export const wikiStyles = `
${uiStyles('.wiki-browser')}
.wiki-browser{container-type:inline-size;display:flex;flex-direction:column;height:100%;min-height:0;font-size:.875rem;line-height:1.25rem}
.wiki-browser-header{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.5rem 1rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-title{margin:0;font-size:1rem;line-height:1.5rem;font-weight:600}
.wiki-browser-status{margin:0;padding:1rem}
.wiki-browser-setup{align-self:center;width:100%;max-width:40rem;margin-block:auto;padding:2rem 1rem;overflow:auto}
.wiki-browser-setup-title{margin:0 0 .25rem;font-size:1rem;line-height:1.5rem;font-weight:600}
.wiki-browser-setup-path{overflow-wrap:anywhere;color:var(--ui-text-secondary)}
.wiki-browser-setup-steps{display:flex;flex-direction:column;gap:.75rem;margin:1rem 0 0;padding-left:1.25rem;color:var(--ui-text-secondary)}
.wiki-browser-setup-text{margin:0}
.wiki-browser-setup-command{margin:.375rem 0 0;padding:.5rem .75rem;border:1px solid var(--ui-stroke-secondary);border-radius:.25rem;background:var(--ui-row-hover-background);color:var(--ui-text-primary);font-size:.8125rem;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}
.wiki-browser-body{display:grid;flex:1;min-height:0;grid-template-rows:auto minmax(0,1fr)}
.wiki-browser-files{display:flex;flex-direction:column;gap:.5rem;max-height:16rem;overflow:auto;padding:.75rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-list{margin:0;padding:0;list-style:none}
.wiki-browser-row{display:block;width:100%;padding:.375rem .5rem;border:0;border-radius:.25rem;background:none;color:var(--ui-text-secondary);font:inherit;text-align:left;overflow-wrap:anywhere;cursor:pointer}
.wiki-browser-row:hover{background:var(--portal-surface-row-hover,var(--ui-row-hover-background));color:var(--ui-text-primary)}
.wiki-browser-row[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background));color:var(--ui-text-primary);font-weight:500}
.wiki-browser-control{flex-shrink:0;padding:.25rem .5rem;border:1px solid var(--ui-stroke-secondary);border-radius:.25rem;background:none;color:inherit;font:inherit;cursor:pointer}
.wiki-browser-control:hover{background:var(--ui-control-hover-background)}
.wiki-browser-muted{margin:0;color:var(--ui-text-tertiary)}
.wiki-browser-note{min-width:0;overflow:auto;padding:.75rem 1rem}
.wiki-browser-note-body{max-width:48rem;margin-inline:auto}
.wiki-browser-note-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;padding-bottom:.75rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-path{color:var(--ui-text-tertiary);word-break:break-all}
.wiki-browser-link{appearance:none;display:inline;padding:0;border:0;background:none;color:var(--portal-text-brand,var(--dt-primary));font:inherit;text-align:left;text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone;cursor:pointer}
.wiki-browser-link:hover{color:color-mix(in srgb,var(--portal-text-brand,var(--dt-primary)) 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px}
@container (min-width:48rem){
.wiki-browser-body{grid-template-columns:minmax(12rem,24%) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
.wiki-browser-files{max-height:none;border-bottom:0;border-right:1px solid var(--ui-stroke-secondary)}
.wiki-browser-note{padding-inline:2rem}
}
`
