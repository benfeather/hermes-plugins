/** The page's own stylesheet. The Webapp styles its page tabs itself; the rules under
 * `:where()` here weigh nothing, so they apply only where its own rules are missing, keeping the page
 * usable if a Webapp update renames them. Colours and type come only from its `--portal-*` and
 * `--ui-*` variables. */
export const memoryStyles = `
.honcho-browser{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem)}
.honcho-browser-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;padding:0 1rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
.honcho-browser-header .portal-page-tabs{border-bottom:0}
.honcho-browser-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.5rem}
.honcho-browser-scope{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}
.honcho-browser-picker{display:flex;align-items:center;gap:.5rem}
.honcho-browser-picker-label{color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem)}
.honcho-browser-picker-trigger{min-width:9rem;max-width:16rem}
.honcho-browser-body{flex:1;min-height:0;overflow:auto}
.honcho-browser-split{display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0}
.honcho-browser-sidebar{display:flex;flex-direction:column;gap:.5rem;min-height:0;overflow:auto;padding:.75rem .5rem;border-right:1px solid var(--ui-stroke-secondary)}
.honcho-browser-detail{min-width:0;overflow:auto;padding:1rem 1.5rem}
.honcho-browser-filters{display:flex;flex-direction:column;gap:.5rem;padding:0 .25rem .25rem}
.honcho-browser-search{display:flex;align-items:center;gap:.25rem}
.honcho-browser-search>input{flex:1;min-width:0}
.honcho-browser-filter-toggle{position:relative;flex:none}
.honcho-browser-filter-dot{position:absolute;top:.25rem;right:.25rem;width:.375rem;height:.375rem;border-radius:50%;background:var(--portal-text-brand,var(--ui-accent))}
.honcho-browser-filter-panel{display:flex;flex-direction:column;gap:.5rem}
.honcho-browser-filter-panel[hidden]{display:none}
.honcho-browser-dates{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
.honcho-browser-rows{display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none}
.honcho-browser-rows[aria-busy=true]>li>button{opacity:.6;transition:opacity var(--portal-motion-base,.2s)}
.honcho-browser-row{display:flex;flex-direction:column;gap:.25rem;width:100%;padding:.5rem .625rem;border:0;border-radius:var(--portal-radius-control,.375rem);background:none;color:inherit;font:inherit;text-align:left}
button.honcho-browser-row{cursor:pointer}
button.honcho-browser-row:hover{background:var(--portal-surface-row-hover,var(--ui-row-hover-background))}
.honcho-browser-row[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background))}
.honcho-browser-row-head{display:flex;align-items:baseline;gap:.5rem;min-width:0}
.honcho-browser-row-title{min-width:0;overflow:hidden;font-weight:var(--portal-weight-semibold,600);text-overflow:ellipsis;white-space:nowrap}
.honcho-browser-row-meta{overflow-wrap:anywhere;color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem)}
.honcho-browser-row-date{flex:none;margin-left:auto;color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem);white-space:nowrap}
.honcho-browser-row-summary{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;color:var(--portal-text-secondary,var(--ui-text-secondary));font-size:var(--portal-type-meta-size,.75rem)}
.honcho-browser-row-content{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow-wrap:anywhere}
.honcho-browser-badge{flex:none;padding:0 .375rem;border-radius:var(--portal-radius-control,.375rem);background:var(--portal-surface-selected,var(--ui-row-active-background));color:var(--portal-text-secondary,var(--ui-text-secondary));font-size:var(--portal-type-meta-size,.75rem)}
.honcho-browser-skeleton-title{height:.875rem;width:70%;margin-block:.0625rem}
.honcho-browser-skeleton-meta{height:.625rem;width:55%;margin-block:.0625rem}
.honcho-browser-more{align-self:center;margin:.25rem 0}
.honcho-browser-session{display:flex;flex-direction:column;gap:1.25rem;max-width:56rem}
.honcho-browser-session[aria-busy=true]{opacity:.6;transition:opacity var(--portal-motion-base,.2s)}
.honcho-browser-title{margin:0;font-size:1.125rem;font-weight:var(--portal-weight-medium,500)}
.honcho-browser-block{display:flex;flex-direction:column;gap:.375rem}
.honcho-browser-heading{margin:0;color:var(--portal-text-secondary,var(--ui-text-secondary));font-size:var(--portal-type-meta-size,.75rem);font-weight:var(--portal-weight-medium,500);text-transform:uppercase;letter-spacing:.04em}
.honcho-browser-facts{display:flex;flex-direction:column;gap:.25rem;margin:0;padding-inline-start:1.25rem;list-style:disc}
.honcho-browser-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.honcho-browser-markdown{overflow-wrap:anywhere;line-height:1.5}
.honcho-browser-markdown>*>:first-child{margin-top:0}
.honcho-browser-markdown :is(h1,h2,h3,h4,h5,h6){margin:1rem 0 .375rem;color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem);font-weight:var(--portal-weight-semibold,600);line-height:1.4}
.honcho-browser-markdown :is(p,ul,ol){margin:0 0 .5rem}
.honcho-browser-markdown p{white-space:pre-line}
.honcho-browser-markdown :is(ul,ol){padding-inline-start:1.25rem}
.honcho-browser-markdown ul{list-style:disc}
.honcho-browser-markdown ol{list-style:decimal}
.honcho-browser-markdown li+li{margin-top:.25rem}
.honcho-browser-markdown a{color:var(--portal-text-brand,var(--ui-accent));text-decoration:underline;text-underline-offset:.2em}
.honcho-browser-members{display:flex;flex-wrap:wrap;gap:.5rem;margin:0;padding:0;list-style:none}
.honcho-browser-messages{display:flex;flex-direction:column;gap:.25rem}
.honcho-browser-message{display:flex;flex-direction:column;gap:.25rem;padding:.5rem .625rem;border-radius:var(--portal-radius-control,.375rem)}
.honcho-browser-message[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background))}
.honcho-browser-open{align-self:flex-start}
.honcho-browser-premises{margin-left:1rem;padding-left:.5rem;border-left:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
.honcho-browser-search-page{display:flex;flex-direction:column;gap:.75rem;padding:.75rem 1rem}
.honcho-browser-search-bar{display:flex;align-items:flex-start;gap:.5rem}
.honcho-browser-search-bar>.honcho-browser-filters{flex:1;max-width:48rem;padding:0}
.honcho-browser-search-bar>button[aria-pressed=true]{background:var(--portal-surface-selected,var(--ui-row-active-background))}
.honcho-browser-searching{margin:0;padding:1rem 0;color:var(--portal-text-tertiary,var(--ui-text-tertiary))}
.honcho-browser-results{width:100%;border-collapse:collapse}
.honcho-browser-results[aria-busy=true]{opacity:.6;transition:opacity var(--portal-motion-base,.2s)}
.honcho-browser-results th{padding:.375rem .625rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary));color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem);font-weight:var(--portal-weight-medium,500);text-align:left}
.honcho-browser-results td{padding:.5rem .625rem;vertical-align:top}
.honcho-browser-results tbody tr{cursor:pointer}
.honcho-browser-results tbody tr:hover{background:var(--portal-surface-row-hover,var(--ui-row-hover-background))}
.honcho-browser-results mark{border-radius:2px;background:var(--portal-surface-selected,var(--ui-row-active-background));color:inherit;font-weight:var(--portal-weight-semibold,600)}
.honcho-browser-results-date{color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem);white-space:nowrap}
.honcho-browser-results-session{max-width:16rem;overflow-wrap:anywhere}
.honcho-browser-status{margin:0;padding:1rem 0;color:var(--portal-text-danger,var(--ui-red))}
:where(.honcho-browser) :where(.portal-page-tabs){display:flex;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
:where(.honcho-browser) :where(.portal-page-tabs-list){display:flex;gap:1.5rem}
:where(.honcho-browser) :where(.portal-page-tabs-list>[role=tab]){height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer}
:where(.honcho-browser) :where(.portal-page-tabs-list>[aria-selected=true]){border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:500}
:where(.honcho-browser) :where(.portal-page-tab-content){display:inline-flex;gap:.375rem}
:where(.honcho-browser) :where(.portal-page-tab-label){white-space:nowrap}
`
