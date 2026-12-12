// plugins/wiki-browser/src/plugin.tsx
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

// packages/ui/src/content-column.tsx
import { jsx } from "react/jsx-runtime";
function ContentColumn({ children }) {
  return /* @__PURE__ */ jsx("div", {
    className: "ui-content-column",
    children
  });
}
// packages/ui/src/date-range.tsx
import { Input } from "@hermes/plugin-sdk";
import { useId } from "react";
// packages/ui/src/filter-bar.tsx
import { useId as useId3 } from "react";

// packages/ui/src/icon-button.tsx
import { Button, Codicon } from "@hermes/plugin-sdk";
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
function IconButton({
  icon,
  label,
  title = label,
  onClick,
  expanded,
  controls,
  children
}) {
  return /* @__PURE__ */ jsxs(Button, {
    variant: "ghost",
    size: "sm",
    "aria-label": label,
    title,
    "aria-expanded": expanded,
    "aria-controls": controls,
    className: "ui-icon-button",
    onClick,
    children: [
      /* @__PURE__ */ jsx2(Codicon, {
        name: icon,
        "aria-hidden": "true"
      }),
      children
    ]
  });
}
function RefreshButton({ onRefresh }) {
  return /* @__PURE__ */ jsx2(IconButton, {
    icon: "refresh",
    label: "Refresh",
    onClick: onRefresh
  });
}

// packages/ui/src/search-input.tsx
import { Input as Input2 } from "@hermes/plugin-sdk";
import { useId as useId2 } from "react";
import { jsx as jsx3, jsxs as jsxs2, Fragment } from "react/jsx-runtime";
var PLACEHOLDER = "search...";
function SearchInput({ label, value, onChange, onSubmit }) {
  const hintId = useId2();
  return /* @__PURE__ */ jsxs2(Fragment, {
    children: [
      /* @__PURE__ */ jsx3(Input2, {
        type: "search",
        "aria-label": label,
        "aria-describedby": onSubmit === undefined ? undefined : hintId,
        placeholder: PLACEHOLDER,
        value: value ?? "",
        onChange: (event) => {
          onChange(event.currentTarget.value);
        },
        onKeyDown: (event) => {
          if (event.key === "Enter")
            onSubmit?.();
        }
      }),
      onSubmit === undefined ? undefined : /* @__PURE__ */ jsx3("span", {
        id: hintId,
        hidden: true,
        children: "Press Enter to search."
      })
    ]
  });
}

// packages/ui/src/stored-flag.ts
import { useState } from "react";
// packages/ui/src/markdown.tsx
import { Streamdown } from "@hermes/plugin-sdk";
import { createContext, useContext } from "react";
import { jsx as jsx4 } from "react/jsx-runtime";
var noRehypePlugins = [];
var webLink = /^(?:https?:\/\/|mailto:)/iu;
var scheme = /^[a-z][\d+.a-z-]*:/iu;
var ignoredInUrl = /[\s\p{Cc}]/gu;
var noResolver = () => {
  return;
};
var ResolverContext = createContext(noResolver);
function Link({ href = "", children }) {
  const resolve = useContext(ResolverContext);
  const bare = href.replaceAll(ignoredInUrl, "");
  if (webLink.test(bare)) {
    return /* @__PURE__ */ jsx4("a", {
      href,
      target: "_blank",
      rel: "noopener noreferrer",
      className: "ui-markdown-link",
      children
    });
  }
  const open = scheme.test(bare) ? undefined : resolve(href);
  if (open === undefined)
    return /* @__PURE__ */ jsx4("span", {
      children
    });
  return /* @__PURE__ */ jsx4("button", {
    type: "button",
    className: "ui-markdown-link",
    onClick: open,
    children
  });
}
function ImageAlt({ alt }) {
  return /* @__PURE__ */ jsx4("span", {
    children: alt
  });
}
var components = { a: Link, img: ImageAlt };
function Markdown({ children, resolveLink = noResolver }) {
  return /* @__PURE__ */ jsx4(ResolverContext.Provider, {
    value: resolveLink,
    children: /* @__PURE__ */ jsx4("div", {
      className: "ui-markdown",
      children: /* @__PURE__ */ jsx4(Streamdown, {
        mode: "static",
        controls: false,
        parseIncompleteMarkdown: false,
        skipHtml: true,
        rehypePlugins: noRehypePlugins,
        components,
        children
      })
    })
  });
}
// packages/ui/src/page-tabs.tsx
import { useLayoutEffect, useRef } from "react";
// packages/ui/src/picker.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hermes/plugin-sdk";
// packages/ui/src/row-list.tsx
import { Button as Button2, EmptyState } from "@hermes/plugin-sdk";

// packages/ui/src/states.tsx
import { Skeleton } from "@hermes/plugin-sdk";
import { jsx as jsx5, jsxs as jsxs3, Fragment as Fragment2 } from "react/jsx-runtime";
function ErrorMessage({ children }) {
  return /* @__PURE__ */ jsx5("p", {
    role: "alert",
    className: "ui-status",
    "data-tone": "danger",
    children
  });
}
function PlaceholderLines() {
  return /* @__PURE__ */ jsxs3(Fragment2, {
    children: [
      /* @__PURE__ */ jsx5(Skeleton, {
        className: "ui-skeleton-title"
      }),
      /* @__PURE__ */ jsx5(Skeleton, {
        className: "ui-skeleton-meta"
      })
    ]
  });
}
function DetailPlaceholder({ error }) {
  if (error !== undefined)
    return /* @__PURE__ */ jsx5(ErrorMessage, {
      children: error
    });
  return /* @__PURE__ */ jsx5("div", {
    "aria-busy": "true",
    className: "ui-placeholder",
    children: /* @__PURE__ */ jsx5(PlaceholderLines, {})
  });
}

// packages/ui/src/row-list.tsx
import { jsx as jsx6, jsxs as jsxs4, Fragment as Fragment3 } from "react/jsx-runtime";
var PLACEHOLDER_ROWS = 8;
function Placeholders() {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => /* @__PURE__ */ jsx6("li", {
    "aria-hidden": "true",
    className: "ui-row",
    children: /* @__PURE__ */ jsx6(PlaceholderLines, {})
  }, index));
}
function RowList({ label, list, emptyTitle, children }) {
  return /* @__PURE__ */ jsxs4(Fragment3, {
    children: [
      list.error === undefined ? undefined : /* @__PURE__ */ jsx6(ErrorMessage, {
        children: list.error
      }),
      /* @__PURE__ */ jsx6("ul", {
        "aria-label": label,
        "aria-busy": list.loading || list.items === undefined,
        className: "ui-rows",
        children: list.items === undefined ? /* @__PURE__ */ jsx6(Placeholders, {}) : children
      }),
      list.items?.length === 0 ? /* @__PURE__ */ jsx6(EmptyState, {
        title: emptyTitle
      }) : undefined,
      list.loadMore === undefined ? undefined : /* @__PURE__ */ jsx6(Button2, {
        variant: "ghost",
        size: "sm",
        className: "ui-load-more",
        disabled: list.loading,
        onClick: list.loadMore,
        children: "Load more"
      })
    ]
  });
}
// packages/ui/src/sidebar-layout.tsx
import { Button as Button3, Codicon as Codicon2 } from "@hermes/plugin-sdk";
import { jsx as jsx7, jsxs as jsxs5 } from "react/jsx-runtime";
function SidebarLayout({
  sidebar,
  detail,
  header,
  closeDetail,
  children
}) {
  return /* @__PURE__ */ jsxs5("div", {
    className: "ui-sidebar-layout",
    "data-detail-open": closeDetail === undefined ? undefined : "",
    children: [
      /* @__PURE__ */ jsxs5("nav", {
        "aria-label": sidebar,
        className: "ui-sidebar",
        children: [
          header === undefined ? undefined : /* @__PURE__ */ jsx7("div", {
            className: "ui-sidebar-header",
            children: header
          }),
          /* @__PURE__ */ jsx7("div", {
            className: "ui-sidebar-list",
            children: children[0]
          })
        ]
      }),
      closeDetail === undefined ? undefined : /* @__PURE__ */ jsx7("div", {
        className: "ui-detail-back",
        children: /* @__PURE__ */ jsxs5(Button3, {
          variant: "ghost",
          size: "sm",
          onClick: closeDetail,
          children: [
            /* @__PURE__ */ jsx7(Codicon2, {
              name: "chevron-left",
              "aria-hidden": "true"
            }),
            "Back"
          ]
        })
      }),
      /* @__PURE__ */ jsx7("section", {
        "aria-label": detail,
        className: "ui-detail",
        children: /* @__PURE__ */ jsx7(ContentColumn, {
          children: children[1]
        })
      })
    ]
  });
}
// packages/ui/src/date-range-rules.ts
var dateRangeRules = [
  [
    ".ui-date-range",
    "display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.5rem .75rem;align-items:center"
  ]
];

// packages/ui/src/filter-bar-rules.ts
var filterBarRules = [
  [".ui-filter-bar", "display:flex;flex-direction:column;gap:.5rem"],
  [".ui-filter-bar-search", "display:flex;align-items:center;gap:.25rem"],
  [".ui-filter-bar-search>input", "flex:1;min-width:0"],
  [
    ".ui-filter-panel",
    "display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.5rem .75rem;align-items:center"
  ],
  [
    ".ui-filter-bar .ui-filter-panel>*",
    "display:grid;grid-column:1/-1;grid-template-columns:subgrid;gap:inherit;align-items:center"
  ],
  [".ui-filter-panel :is(button,input)", "width:100%;min-width:0;max-width:none"],
  [".ui-filter-panel[hidden]", "display:none"]
];

// packages/ui/src/theme.ts
var dividerWidth = "1px";
var theme = {
  primaryText: "var(--portal-text-primary,var(--ui-text-primary))",
  secondaryText: "var(--portal-text-secondary,var(--ui-text-secondary))",
  tertiaryText: "var(--portal-text-tertiary,var(--ui-text-tertiary))",
  brandText: "var(--portal-text-brand,var(--ui-accent))",
  dangerText: "var(--portal-text-danger,var(--ui-red))",
  selectedSurface: "var(--portal-surface-selected,var(--ui-row-active-background))",
  hoverSurface: "var(--portal-surface-row-hover,var(--ui-row-hover-background))",
  dividerWidth,
  divider: `${dividerWidth} solid var(--portal-stroke-divider,var(--ui-stroke-secondary))`,
  bodySize: "var(--portal-type-body-size,.875rem)",
  metaSize: "var(--portal-type-meta-size,.75rem)",
  mediumWeight: "var(--portal-weight-medium,500)",
  semiboldWeight: "var(--portal-weight-semibold,600)",
  controlRadius: "var(--portal-radius-control,.375rem)",
  touchTarget: "var(--portal-touch-target,2.75rem)",
  placeholderFade: "opacity:.6;transition:opacity var(--portal-motion-base,.2s)"
};

// packages/ui/src/icon-button-rules.ts
var iconButtonRules = [
  [".ui-icon-button", "position:relative;flex:none"],
  [
    ".ui-filter-dot",
    `position:absolute;top:.25rem;right:.25rem;width:.375rem;height:.375rem;border-radius:50%;background:${theme.brandText}`
  ]
];
var iconButtonTouchRules = [
  [".ui-icon-button", `min-width:${theme.touchTarget};min-height:${theme.touchTarget}`]
];

// packages/ui/src/markdown-rules.ts
var brand = theme.brandText;
var semibold = `font-weight:${theme.semiboldWeight}`;
var h1 = "font-size:1.875rem;line-height:2.25rem";
var headings = [
  ["h1", h1],
  ["h2", "font-size:1.5rem;line-height:2rem"],
  ["h3", "font-size:1.25rem;line-height:1.75rem"],
  ["h4", "font-size:1.125rem;line-height:1.75rem"],
  ["h5", "font-size:1rem;line-height:1.5rem"],
  ["h6", `font-size:${theme.bodySize};line-height:1.25rem`]
];
var markdownRules = [
  [".ui-markdown", `color:${theme.primaryText};font-size:${theme.bodySize};line-height:1.25rem`],
  [".ui-markdown>*>*", "margin-block:0 1rem"],
  [".ui-markdown :is(h1,h2,h3,h4,h5,h6)", `margin-block:1.5rem .5rem;${semibold}`],
  ...headings.map(([level, declarations]) => [`.ui-markdown ${level}`, declarations]),
  [
    ".ui-markdown h1[data-streamdown]",
    `font-family:var(--portal-font-body,inherit);${h1};letter-spacing:0;${semibold}`
  ],
  [".ui-markdown hr", "margin-block:1.5rem"],
  [".ui-markdown>*>:first-child", "margin-top:0"],
  [".ui-markdown>*>:last-child", "margin-bottom:0"],
  [".ui-markdown :is(ul,ol)", "padding:0;list-style-position:inside"],
  [".ui-markdown li :is(ul,ol)", "padding-left:1.5rem"],
  [".ui-markdown li>p", "display:inline"],
  [".ui-markdown ul", "list-style-type:disc"],
  [".ui-markdown ol", "list-style-type:decimal"],
  [".ui-markdown li", "padding-block:.25rem"],
  [".ui-markdown strong", semibold],
  [".ui-markdown blockquote", `padding-left:1rem;color:${theme.tertiaryText};font-style:italic`],
  [
    ".ui-markdown :not(pre)>code",
    `padding:.125rem .375rem;border-radius:.25rem;font-family:var(--portal-font-mono,monospace);font-size:${theme.bodySize}`
  ],
  [".ui-markdown :is(th,td)", `padding:.5rem 1rem;font-size:${theme.bodySize}`],
  [".ui-markdown th", `text-align:left;white-space:nowrap;${semibold}`],
  [
    ".ui-markdown-link",
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`
  ],
  [
    "button.ui-markdown-link",
    "appearance:none;display:inline;padding:0;border:0;background:none;font:inherit;text-align:left;cursor:pointer"
  ],
  [
    ".ui-markdown-link:hover",
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`
  ]
];

// packages/ui/src/page-tabs-rules.ts
var pageTabsRules = [
  [".portal-page-tabs", "display:flex", "fallback"],
  [".portal-page-tabs-list", "display:flex;gap:1.5rem", "fallback"],
  [
    ".portal-page-tabs-list>[role=tab]",
    "height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer",
    "fallback"
  ],
  [
    ".portal-page-tabs-list>[aria-selected=true]",
    `border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:${theme.mediumWeight}`,
    "fallback"
  ],
  [".portal-page-tab-content", "display:inline-flex;gap:.375rem", "fallback"],
  [".portal-page-tab-label", "white-space:nowrap", "fallback"]
];

// packages/ui/src/page-rules.ts
var pageRules = [["&", "container:ui-page/inline-size"]];

// packages/ui/src/picker-rules.ts
var pickerRules = [
  [".ui-picker", "display:flex;align-items:center;gap:.5rem"],
  [".ui-field-label", `color:${theme.tertiaryText};font-size:${theme.metaSize}`],
  [".ui-picker-trigger", "min-width:9rem;max-width:16rem"]
];

// packages/ui/src/row-list-rules.ts
var rowListRules = [
  [".ui-rows", "display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none"],
  [".ui-rows[aria-busy=true]>li>button", theme.placeholderFade],
  [
    ".ui-row",
    `display:flex;flex-direction:column;gap:.25rem;width:100%;padding:.5rem .625rem;border:0;border-radius:${theme.controlRadius};background:none;color:inherit;font:inherit;text-align:left`
  ],
  ["button.ui-row", "cursor:pointer"],
  ["button.ui-row:hover", `background:${theme.hoverSurface}`],
  [".ui-row[aria-current=true]", `background:${theme.selectedSurface}`],
  [".ui-load-more", "align-self:center;margin:.25rem 0"]
];

// packages/ui/src/sidebar-layout-rules.ts
var sidebarLayoutRules = [
  [
    ".ui-sidebar-layout",
    "display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0"
  ],
  [
    ".ui-sidebar",
    `display:flex;flex-direction:column;min-height:0;border-right:${theme.dividerWidth} solid var(--ui-stroke-secondary)`
  ],
  [".ui-sidebar-header", `flex:none;padding:.75rem .5rem;border-bottom:${theme.divider}`],
  [
    ".ui-sidebar-list",
    "display:flex;flex-direction:column;flex:1;gap:.5rem;min-height:0;overflow:auto;padding:.5rem"
  ],
  [".ui-detail", "min-width:0;overflow:auto;padding:1rem 1.5rem"],
  [".ui-detail-back", "display:none"],
  [".ui-content-column", "max-width:48rem;margin:0 auto"]
];
var sidebarLayoutNarrowRules = [
  [
    ".ui-sidebar-layout",
    "grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)"
  ],
  [".ui-sidebar-layout>:is(.ui-sidebar,.ui-detail)", "grid-area:2/1"],
  [".ui-sidebar", "border-right:0"],
  [".ui-detail", "padding:1rem"],
  [".ui-sidebar-layout[data-detail-open] .ui-sidebar", "visibility:hidden"],
  [".ui-sidebar-layout:not([data-detail-open]) .ui-detail", "visibility:hidden"],
  [
    ".ui-sidebar-layout[data-detail-open] .ui-detail-back",
    `display:flex;grid-area:1/1;padding:.25rem .5rem;border-bottom:${theme.divider}`
  ]
];

// packages/ui/src/states-rules.ts
var statesRules = [
  [".ui-status", "margin:0;padding:1rem 0"],
  [".ui-status[data-tone=danger]", `color:${theme.dangerText}`],
  [
    ".ui-placeholder",
    `display:flex;flex-direction:column;gap:1.25rem;max-width:56rem;${theme.placeholderFade}`
  ],
  [".ui-skeleton-title", "height:.875rem;width:70%;margin-block:.0625rem"],
  [".ui-skeleton-meta", "height:.625rem;width:55%;margin-block:.0625rem"]
];

// packages/ui/src/top-bar-rules.ts
var controlHeight = "2.25rem";
var controlsPadding = ".5rem";
var topBarRules = [
  [
    ".ui-top-bar",
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;min-height:calc(${controlHeight} + 2 * ${controlsPadding} + ${theme.dividerWidth});padding:0 1rem;border-bottom:${theme.divider}`
  ],
  [".ui-top-bar-start", "display:flex;align-items:center;gap:1rem"],
  [
    ".ui-top-bar .ui-top-bar-start h1.ui-top-bar-title",
    `margin:0;white-space:nowrap;font-family:var(--portal-font-body,inherit);font-size:${theme.bodySize};line-height:1.25rem;letter-spacing:0;font-weight:${theme.semiboldWeight};color:${theme.primaryText}`
  ],
  [".ui-top-bar-divider", `align-self:center;height:1.25rem;border-left:${theme.divider}`],
  [".ui-top-bar .portal-page-tabs", "border-bottom:0"],
  [
    ".ui-top-bar-controls",
    `display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:${controlsPadding}`
  ]
];
var topBarNarrowRules = [
  [".ui-top-bar-start", "min-width:0;max-width:100%"],
  [".ui-top-bar .portal-page-tabs", "min-width:0;overflow-x:auto;scrollbar-width:none"],
  [".ui-top-bar-controls", "min-width:0"]
];

// packages/ui/src/styles.ts
var NARROW_PAGE = "@container ui-page (width < 48rem)";
var COARSE_POINTER = "@media (hover:none),(pointer:coarse)";
var ruleGroups = [
  pageRules,
  dateRangeRules,
  filterBarRules,
  iconButtonRules,
  markdownRules,
  pageTabsRules,
  pickerRules,
  rowListRules,
  sidebarLayoutRules,
  statesRules,
  topBarRules
];
var narrowGroups = [sidebarLayoutNarrowRules, topBarNarrowRules];
var touchGroups = [iconButtonTouchRules];
function scopeRules(rootClass, rules, condition) {
  const css = rules.map(([selector, declarations, weight]) => {
    if (weight === "fallback")
      return `:where(${rootClass}) :where(${selector}){${declarations}}`;
    const scoped = selector.includes("&") ? selector.replaceAll("&", rootClass) : `${rootClass} ${selector}`;
    return `${scoped}{${declarations}}`;
  }).join(`
`);
  return condition === undefined ? css : `${condition}{${css}}`;
}
function uiStyles(rootClass) {
  return [
    scopeRules(rootClass, ruleGroups.flat()),
    scopeRules(rootClass, narrowGroups.flat(), NARROW_PAGE),
    scopeRules(rootClass, touchGroups.flat(), COARSE_POINTER)
  ].join(`
`);
}
// packages/ui/src/top-bar.tsx
import { jsx as jsx8, jsxs as jsxs6, Fragment as Fragment4 } from "react/jsx-runtime";
function TopBar({ title, tabs, children }) {
  return /* @__PURE__ */ jsxs6("header", {
    className: "ui-top-bar",
    children: [
      /* @__PURE__ */ jsxs6("div", {
        className: "ui-top-bar-start",
        children: [
          /* @__PURE__ */ jsx8("h1", {
            className: "ui-top-bar-title",
            children: title
          }),
          tabs === undefined ? undefined : /* @__PURE__ */ jsxs6(Fragment4, {
            children: [
              /* @__PURE__ */ jsx8("span", {
                "aria-hidden": "true",
                className: "ui-top-bar-divider"
              }),
              tabs
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx8("div", {
        className: "ui-top-bar-controls",
        children
      })
    ]
  });
}
// plugins/wiki-browser/src/styles.ts
var ROOT = ".wiki-browser";
var pageRules2 = [
  [
    "&",
    `display:flex;flex-direction:column;height:100%;min-height:0;font-size:${theme.bodySize};line-height:1.25rem`
  ],
  [".wiki-browser-body", "display:flex;flex-direction:column;flex:1;min-height:0"],
  [".wiki-browser-body>.ui-status", "padding-inline:1rem"],
  [
    ".wiki-browser-setup",
    "align-self:center;width:100%;max-width:40rem;margin-block:auto;padding:2rem 1rem;overflow:auto"
  ],
  [
    ".wiki-browser-setup-title",
    `margin:0 0 .25rem;font-size:1rem;line-height:1.5rem;font-weight:${theme.semiboldWeight}`
  ],
  [".wiki-browser-muted", `margin:0;color:${theme.tertiaryText}`],
  [".wiki-browser-setup-path", `overflow-wrap:anywhere;color:${theme.secondaryText}`],
  [
    ".wiki-browser-setup-steps",
    `display:flex;flex-direction:column;gap:.75rem;margin:1rem 0 0;padding-left:1.25rem;color:${theme.secondaryText}`
  ],
  [".wiki-browser-setup-text", "margin:0"],
  [
    ".wiki-browser-setup-command",
    `margin:.375rem 0 0;padding:.5rem .75rem;border:${theme.divider};border-radius:.25rem;background:${theme.hoverSurface};color:${theme.primaryText};font-size:.8125rem;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all`
  ],
  [".wiki-browser-file", "overflow-wrap:anywhere"],
  [
    ".wiki-browser-note-bar",
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;padding-bottom:.75rem;border-bottom:${theme.divider}`
  ],
  [".wiki-browser-path", `color:${theme.tertiaryText};word-break:break-all`]
];
var wikiStyles = `${uiStyles(ROOT)}
${scopeRules(ROOT, pageRules2)}`;

// plugins/wiki-browser/src/wiki-page.tsx
import { useState as useState4 } from "react";

// plugins/wiki-browser/src/api.ts
function isRecord(data) {
  return typeof data === "object" && data !== null;
}
function isStep(step) {
  return isRecord(step) && typeof step["text"] === "string" && (step["command"] === undefined || typeof step["command"] === "string");
}
function isSetup(setup) {
  return isRecord(setup) && typeof setup["title"] === "string" && typeof setup["path"] === "string" && Array.isArray(setup["steps"]) && setup["steps"].every(isStep);
}
function parseListing(data) {
  if (isRecord(data) && isSetup(data["setup"])) {
    const { title, path, steps } = data["setup"];
    return { setup: { title, path, steps } };
  }
  const files = isRecord(data) ? data["files"] : undefined;
  if (!Array.isArray(files) || !files.every((file) => typeof file === "string")) {
    throw new TypeError("The wiki sent a malformed file list.");
  }
  return { files };
}
function parseNote(data) {
  const markdown = isRecord(data) ? data["markdown"] : undefined;
  if (typeof markdown !== "string")
    throw new TypeError("The wiki sent a malformed note.");
  return markdown;
}

// plugins/wiki-browser/src/file-rows.ts
function byFolderThenPath(a, b) {
  return Number(b.folder) - Number(a.folder) || a.path.localeCompare(b.path);
}
function fileRows(files, folder, search) {
  const query = search.trim().toLowerCase();
  const rows = new Map;
  for (const path of files) {
    if (query) {
      if (path.toLowerCase().includes(query))
        rows.set(path, false);
    } else if (path.startsWith(folder)) {
      const inside = path.slice(folder.length);
      const slash = inside.indexOf("/");
      rows.set(folder + (slash === -1 ? inside : inside.slice(0, slash + 1)), slash !== -1);
    }
  }
  return [...rows].map(([path, isFolder]) => ({ path, folder: isFolder })).toSorted(byFolderThenPath);
}
function parentFolder(folder) {
  const parent = folder.slice(0, -1).split("/").slice(0, -1).join("/");
  return parent ? `${parent}/` : "";
}

// plugins/wiki-browser/src/file-browser.tsx
import { jsx as jsx9, jsxs as jsxs7, Fragment as Fragment5 } from "react/jsx-runtime";
function FileSearch({ query, setQuery }) {
  return /* @__PURE__ */ jsx9(SearchInput, {
    label: "Find a wiki file",
    value: query,
    onChange: setQuery
  });
}
function FileBrowser({
  files,
  query,
  selected,
  select,
  folder,
  setFolder
}) {
  const searching = query.trim() !== "";
  const rows = fileRows(files, folder, query);
  return /* @__PURE__ */ jsxs7(Fragment5, {
    children: [
      !searching && folder && /* @__PURE__ */ jsx9("button", {
        type: "button",
        className: "ui-row",
        onClick: () => {
          setFolder(parentFolder(folder));
        },
        children: "↑ Parent folder"
      }),
      /* @__PURE__ */ jsx9(RowList, {
        label: "Files",
        list: { items: rows, loading: false, error: undefined, loadMore: undefined },
        emptyTitle: "No files found.",
        children: rows.map((row) => /* @__PURE__ */ jsx9("li", {
          children: /* @__PURE__ */ jsx9("button", {
            type: "button",
            "aria-current": row.path === selected ? "true" : undefined,
            className: "ui-row wiki-browser-file",
            onClick: () => {
              if (row.folder)
                setFolder(row.path);
              else
                select(row.path);
            },
            children: searching ? row.path : row.path.slice(folder.length)
          })
        }, row.path))
      })
    ]
  });
}

// plugins/wiki-browser/src/note-view.tsx
import { Button as Button4, EmptyState as EmptyState2 } from "@hermes/plugin-sdk";

// plugins/wiki-browser/src/wikilinks.ts
var wikiPrefix = "#wiki:";
var wikilink = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/gu;
function linkify(text) {
  return text.replaceAll(wikilink, (_, target, alias) => `[${alias ?? target}](${wikiPrefix}${encodeURIComponent(target.trim())})`);
}
function linkifyParagraph(text) {
  const opener = /`+/gu;
  let output = "";
  let start = 0;
  for (let open = opener.exec(text);open; open = opener.exec(text)) {
    const closer = new RegExp(`(?<!\`)\`{${open[0].length}}(?!\`)`, "gu");
    closer.lastIndex = opener.lastIndex;
    if (!closer.test(text))
      continue;
    output += linkify(text.slice(start, open.index)) + text.slice(open.index, closer.lastIndex);
    start = closer.lastIndex;
    opener.lastIndex = closer.lastIndex;
  }
  return output + linkify(text.slice(start));
}
function closesFence(line, marker, fence) {
  return marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker;
}
function rewriteWikilinks(markdown) {
  const output = [];
  let prose = [];
  let fence;
  const flush = () => {
    if (prose.length === 0)
      return;
    output.push(prose.join(`
`).split(/(\n[ \t]*\n)/u).map((paragraph) => linkifyParagraph(paragraph)).join(""));
    prose = [];
  };
  for (const line of markdown.split(`
`)) {
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
    if (fence !== undefined) {
      output.push(line);
      if (closesFence(line, marker, fence))
        fence = undefined;
    } else if (marker === undefined) {
      prose.push(line);
    } else {
      flush();
      output.push(line);
      fence = marker;
    }
  }
  flush();
  return output.join(`
`);
}
function stripFrontmatter(markdown) {
  return markdown.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, "");
}

// plugins/wiki-browser/src/resolve-note.ts
function normalizePath(path) {
  const parts = [];
  for (const part of path.split("/")) {
    if (part === "..") {
      if (parts.length === 0)
        return;
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  }
  return parts.join("/");
}
function decodeTarget(href) {
  const wikiLink = href.startsWith(wikiPrefix);
  const source = wikiLink ? href.slice(wikiPrefix.length) : href.replace(/[?#].*$/su, "");
  try {
    const decoded = decodeURIComponent(source);
    const target = wikiLink ? decoded.replace(/#.*$/su, "") : decoded;
    return target === "" ? undefined : target;
  } catch {
    return;
  }
}
function findByName(name, files) {
  const lowerName = name.toLowerCase();
  const matches = files.filter((file) => file.split("/").at(-1)?.toLowerCase() === lowerName);
  return matches.length === 1 ? matches[0] : undefined;
}
function resolveNote(href, current, files) {
  const target = decodeTarget(href);
  if (target === undefined)
    return;
  const name = /\.md$/iu.test(target) ? target : `${target}.md`;
  const directory = current.slice(0, current.lastIndexOf("/") + 1);
  const candidates = target.startsWith("/") ? [normalizePath(name)] : [normalizePath(directory + name), normalizePath(name)];
  const found = candidates.find((candidate) => candidate !== undefined && files.includes(candidate));
  if (found !== undefined)
    return found;
  const bareWikilink = href.startsWith(wikiPrefix) && !target.includes("/");
  return bareWikilink ? findByName(name, files) : undefined;
}

// plugins/wiki-browser/src/wiki-markdown.tsx
import { jsx as jsx10 } from "react/jsx-runtime";
function WikiMarkdown({
  markdown,
  current,
  files,
  openNote
}) {
  const resolveLink = (href) => {
    const note = resolveNote(href, current, files);
    return note === undefined ? undefined : () => {
      openNote(note);
    };
  };
  return /* @__PURE__ */ jsx10(Markdown, {
    resolveLink,
    children: rewriteWikilinks(stripFrontmatter(markdown))
  });
}

// plugins/wiki-browser/src/note-view.tsx
import { jsx as jsx11, jsxs as jsxs8, Fragment as Fragment6 } from "react/jsx-runtime";
var revokeDelayMs = 1000;
function downloadMarkdown(path, markdown) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = path.slice(path.lastIndexOf("/") + 1);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, revokeDelayMs);
}
function NoteView({ note, selected, files, openNote }) {
  if (selected === undefined) {
    return /* @__PURE__ */ jsx11(EmptyState2, {
      title: "There are no committed Markdown files in this vault yet."
    });
  }
  if (note === undefined)
    return null;
  if ("error" in note)
    return /* @__PURE__ */ jsx11(ErrorMessage, {
      children: note.error
    });
  return /* @__PURE__ */ jsxs8(Fragment6, {
    children: [
      /* @__PURE__ */ jsxs8("div", {
        className: "wiki-browser-note-bar",
        children: [
          /* @__PURE__ */ jsx11("span", {
            className: "wiki-browser-path",
            children: selected
          }),
          /* @__PURE__ */ jsx11(Button4, {
            variant: "outline",
            size: "sm",
            onClick: () => {
              downloadMarkdown(selected, note.data);
            },
            children: "Download Markdown"
          })
        ]
      }),
      /* @__PURE__ */ jsx11(WikiMarkdown, {
        markdown: note.data,
        current: selected,
        files,
        openNote
      })
    ]
  });
}

// plugins/wiki-browser/src/pending-vault.tsx
import { useEffect, useState as useState2 } from "react";
import { jsx as jsx12 } from "react/jsx-runtime";
var PLACEHOLDER_DELAY_MS = 200;
function useSlow() {
  const [slow, setSlow] = useState2(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
    }, PLACEHOLDER_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return slow;
}
function PendingNote() {
  return useSlow() ? /* @__PURE__ */ jsx12(DetailPlaceholder, {
    error: undefined
  }) : undefined;
}
function PendingFiles() {
  const list = { items: undefined, loading: true, error: undefined, loadMore: undefined };
  return useSlow() ? /* @__PURE__ */ jsx12(RowList, {
    label: "Files",
    list,
    emptyTitle: "",
    children: undefined
  }) : undefined;
}

// plugins/wiki-browser/src/setup-notice.tsx
import { useId as useId4 } from "react";
import { jsx as jsx13, jsxs as jsxs9 } from "react/jsx-runtime";
function SetupNotice({ setup }) {
  const title = useId4();
  return /* @__PURE__ */ jsxs9("section", {
    "aria-labelledby": title,
    className: "wiki-browser-setup",
    children: [
      /* @__PURE__ */ jsx13("h2", {
        id: title,
        className: "wiki-browser-setup-title",
        children: setup.title
      }),
      /* @__PURE__ */ jsxs9("p", {
        className: "wiki-browser-muted",
        children: [
          "Wiki path: ",
          /* @__PURE__ */ jsx13("code", {
            className: "wiki-browser-setup-path",
            children: setup.path
          })
        ]
      }),
      /* @__PURE__ */ jsx13("ol", {
        className: "wiki-browser-setup-steps",
        children: setup.steps.map((step) => /* @__PURE__ */ jsxs9("li", {
          children: [
            /* @__PURE__ */ jsx13("p", {
              className: "wiki-browser-setup-text",
              children: step.text
            }),
            step.command === undefined ? undefined : /* @__PURE__ */ jsx13("pre", {
              className: "wiki-browser-setup-command",
              children: /* @__PURE__ */ jsx13("code", {
                children: step.command
              })
            })
          ]
        }, step.text))
      })
    ]
  });
}

// plugins/wiki-browser/src/wiki-request.ts
import { useEffect as useEffect2, useState as useState3 } from "react";
function errorMessage(error) {
  return error instanceof Error && error.message ? error.message : "The wiki could not be loaded.";
}
function useWikiRequest(rest, path, refresh, parse) {
  const [settled, setSettled] = useState3();
  useEffect2(() => {
    if (!path)
      return;
    let current = true;
    const settle = (response) => {
      if (current)
        setSettled({ path, response });
    };
    (async () => {
      try {
        settle({ data: parse(await rest(path)) });
      } catch (error) {
        settle({ error: errorMessage(error) });
      }
    })();
    return () => {
      current = false;
    };
  }, [
    rest,
    path,
    refresh,
    parse
  ]);
  return settled?.path === path ? settled.response : undefined;
}

// plugins/wiki-browser/src/wiki-page.tsx
import { jsx as jsx14, jsxs as jsxs10 } from "react/jsx-runtime";
function folderOf(path) {
  return path.slice(0, path.lastIndexOf("/") + 1);
}
function chooseNote(selection, files) {
  if (selection !== undefined && files.includes(selection))
    return selection;
  return files.includes("index.md") ? "index.md" : files[0];
}
function notePath(selected) {
  return selected === undefined ? "" : `/file?${new URLSearchParams({ path: selected })}`;
}
function useNavigation() {
  const [selection, setSelection] = useState4();
  const [folder, setFolder] = useState4("");
  const [noteOpen, setNoteOpen] = useState4(false);
  const openNote = (path) => {
    setSelection(path);
    setFolder(folderOf(path));
    setNoteOpen(true);
  };
  const closeNote = () => {
    setNoteOpen(false);
  };
  return { selection, folder, setFolder, openNote, noteOpen, closeNote };
}
function Vault({ rest, files, refresh, navigation }) {
  const { selection, folder, setFolder, openNote, noteOpen, closeNote } = navigation;
  const selected = files === undefined ? undefined : chooseNote(selection, files);
  const note = useWikiRequest(rest, notePath(selected), refresh, parseNote);
  const noteLoading = files === undefined || note === undefined && selected !== undefined;
  const [query, setQuery] = useState4("");
  return /* @__PURE__ */ jsxs10(SidebarLayout, {
    sidebar: "Wiki files",
    detail: "Wiki note",
    closeDetail: noteOpen ? closeNote : undefined,
    header: /* @__PURE__ */ jsx14(FileSearch, {
      query,
      setQuery
    }),
    children: [
      files === undefined ? /* @__PURE__ */ jsx14(PendingFiles, {}) : /* @__PURE__ */ jsx14(FileBrowser, {
        files,
        query,
        selected,
        select: openNote,
        folder,
        setFolder
      }),
      noteLoading ? /* @__PURE__ */ jsx14(PendingNote, {}) : /* @__PURE__ */ jsx14(NoteView, {
        note,
        selected,
        files,
        openNote
      }, selected)
    ]
  });
}
function Listing({ rest, listing, refresh, navigation }) {
  if (listing === undefined) {
    return /* @__PURE__ */ jsx14(Vault, {
      rest,
      files: undefined,
      refresh,
      navigation
    });
  }
  if ("error" in listing)
    return /* @__PURE__ */ jsx14(ErrorMessage, {
      children: listing.error
    });
  if ("setup" in listing.data)
    return /* @__PURE__ */ jsx14(SetupNotice, {
      setup: listing.data.setup
    });
  return /* @__PURE__ */ jsx14(Vault, {
    rest,
    files: listing.data.files,
    refresh,
    navigation
  });
}
function WikiPage({ rest }) {
  const [refresh, setRefresh] = useState4(0);
  const listing = useWikiRequest(rest, "/files", refresh, parseListing);
  const navigation = useNavigation();
  return /* @__PURE__ */ jsxs10("section", {
    "aria-label": "Wiki",
    className: "wiki-browser",
    "data-page-surface": "",
    children: [
      /* @__PURE__ */ jsx14(TopBar, {
        title: "Wiki",
        children: /* @__PURE__ */ jsx14(RefreshButton, {
          onRefresh: () => {
            setRefresh((value) => value + 1);
          }
        })
      }),
      /* @__PURE__ */ jsx14("div", {
        className: "wiki-browser-body",
        children: /* @__PURE__ */ jsx14(Listing, {
          rest,
          listing,
          refresh,
          navigation
        })
      })
    ]
  });
}

// plugins/wiki-browser/src/plugin.tsx
import { jsx as jsx15 } from "react/jsx-runtime";
var path = "/wiki";
var plugin = {
  id: "wiki-browser",
  name: "Wiki",
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement("style");
    style.textContent = wikiStyles;
    document.head.append(style);
    ctx.onDispose(() => {
      style.remove();
    });
    ctx.registerMany([
      { id: "page", area: ROUTES_AREA, data: { path }, render: () => /* @__PURE__ */ jsx15(WikiPage, {
        rest: ctx.rest
      }) },
      { id: "nav", area: SIDEBAR_NAV_AREA, data: { path, label: "Wiki", codicon: "book" } }
    ]);
  }
};
var plugin_default = plugin;
export {
  plugin_default as default
};
