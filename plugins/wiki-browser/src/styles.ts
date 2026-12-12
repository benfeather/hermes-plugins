import { uiStyles } from '@hermes-plugins/ui'

const divider = '1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))'

/** The page's own stylesheet, after the library's: the Webapp's compiled CSS holds only the utility
 * classes its own source uses. A rule that overrides a library rule carries the root class, as the
 * library's rules do, so it weighs as much and comes later. */
export const wikiStyles = `
${uiStyles('.wiki-browser')}
.wiki-browser{container-type:inline-size;display:flex;flex-direction:column;height:100%;min-height:0;font-size:var(--portal-type-body-size,.875rem);line-height:1.25rem}
.wiki-browser-body{display:flex;flex-direction:column;flex:1;min-height:0}
.wiki-browser-status{margin:0;padding:1rem}
.wiki-browser .wiki-browser-body>.ui-status{padding-inline:1rem}
.wiki-browser-setup{align-self:center;width:100%;max-width:40rem;margin-block:auto;padding:2rem 1rem;overflow:auto}
.wiki-browser-setup-title{margin:0 0 .25rem;font-size:1rem;line-height:1.5rem;font-weight:var(--portal-weight-semibold,600)}
.wiki-browser-muted{margin:0;color:var(--portal-text-tertiary,var(--ui-text-tertiary))}
.wiki-browser-setup-path{overflow-wrap:anywhere;color:var(--portal-text-secondary,var(--ui-text-secondary))}
.wiki-browser-setup-steps{display:flex;flex-direction:column;gap:.75rem;margin:1rem 0 0;padding-left:1.25rem;color:var(--portal-text-secondary,var(--ui-text-secondary))}
.wiki-browser-setup-text{margin:0}
.wiki-browser-setup-command{margin:.375rem 0 0;padding:.5rem .75rem;border:${divider};border-radius:.25rem;background:var(--portal-surface-row-hover,var(--ui-row-hover-background));color:var(--portal-text-primary,var(--ui-text-primary));font-size:.8125rem;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}
.wiki-browser-file{overflow-wrap:anywhere}
.wiki-browser-note-body{max-width:48rem;margin-inline:auto}
.wiki-browser-note-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;padding-bottom:.75rem;border-bottom:${divider}}
.wiki-browser-path{color:var(--portal-text-tertiary,var(--ui-text-tertiary));word-break:break-all}
.wiki-browser-link{appearance:none;display:inline;padding:0;border:0;background:none;font:inherit;text-align:left;cursor:pointer}
@container (max-width:48rem){
.wiki-browser .ui-sidebar-layout{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
.wiki-browser .ui-sidebar{max-height:16rem;border-right:0;border-bottom:${divider}}
}
`
