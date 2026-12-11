/** The page's own stylesheet. The Webapp styles its page header and tabs itself; the rules under
 * `:where()` here weigh nothing, so they apply only where its own rules are missing, keeping the page
 * usable if a Webapp update renames them. Colours and type come only from its `--portal-*` and
 * `--ui-*` variables. */
export const memoryStyles = `
.honcho-browser{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem)}
.honcho-browser-stage{display:flex;flex:1;flex-direction:column;min-height:0;padding-block:var(--portal-page-top,1.5rem) 0}
.honcho-browser-scope{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}
.honcho-browser-picker{display:flex;align-items:center;gap:.5rem}
.honcho-browser-picker-label{color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem)}
.honcho-browser-picker-trigger{min-width:9rem;max-width:16rem}
.honcho-browser-body{flex:1;min-height:0;overflow:auto}
.honcho-browser-status{margin:0;padding:1rem 0;color:var(--portal-text-danger,var(--ui-red))}
:where(.honcho-browser) :where(.page-stage){padding-inline:2rem}
:where(.honcho-browser) :where(.portal-page-header){display:grid;gap:1rem;margin-bottom:1rem}
:where(.honcho-browser) :where(.portal-page-header-block){display:grid}
:where(.honcho-browser) :where(.portal-page-header-title){display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'title actions' 'description description';align-items:center;column-gap:1rem}
:where(.honcho-browser) :where(.portal-page-header-title>h1){grid-area:title;margin:0;font-size:1.5rem}
:where(.honcho-browser) :where(.portal-page-header-description){grid-area:description;margin-top:.375rem;color:var(--portal-page-description-ink,var(--ui-text-secondary))}
:where(.honcho-browser) :where(.portal-page-header-actions){display:flex;grid-area:actions;justify-content:flex-end;gap:.5rem}
:where(.honcho-browser) :where(.portal-page-tabs){display:flex;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
:where(.honcho-browser) :where(.portal-page-tabs-list){display:flex;gap:1.5rem}
:where(.honcho-browser) :where(.portal-page-tabs-list>[role=tab]){height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer}
:where(.honcho-browser) :where(.portal-page-tabs-list>[aria-selected=true]){border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:500}
:where(.honcho-browser) :where(.portal-page-tab-content){display:inline-flex;gap:.375rem}
:where(.honcho-browser) :where(.portal-page-tab-label){white-space:nowrap}
`
