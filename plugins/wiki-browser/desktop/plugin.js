// plugins/wiki-browser/src/plugin.tsx
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

// packages/ui/src/date-range.tsx
import { Input } from "@hermes/plugin-sdk";
// packages/ui/src/filter-bar.tsx
import { useId } from "react";

// packages/ui/src/icon-button.tsx
import { Button, Codicon } from "@hermes/plugin-sdk";

// packages/ui/src/search-input.tsx
import { Input as Input2 } from "@hermes/plugin-sdk";

// packages/ui/src/stored-flag.ts
import { useState } from "react";
// packages/ui/src/markdown.tsx
import { Streamdown } from "@hermes/plugin-sdk";
import { useMemo } from "react";
import { jsx } from "react/jsx-runtime";
var noRehypePlugins = [];
var webLink = /^(?:https?:\/\/|mailto:)/iu;
var scheme = /^[a-z][\d+.a-z-]*:/iu;
var ignoredInUrl = /[\s\p{Cc}]/gu;
function LinkText({ children }) {
  return /* @__PURE__ */ jsx("span", {
    children
  });
}
function ImageAlt({ alt }) {
  return /* @__PURE__ */ jsx("span", {
    children: alt
  });
}
function linkFor(Local) {
  return function Link({ href = "", children }) {
    const bare = href.replaceAll(ignoredInUrl, "");
    if (webLink.test(bare)) {
      return /* @__PURE__ */ jsx("a", {
        href,
        target: "_blank",
        rel: "noopener noreferrer",
        className: "ui-markdown-link",
        children
      });
    }
    if (scheme.test(bare))
      return /* @__PURE__ */ jsx(LinkText, {
        href,
        children
      });
    return /* @__PURE__ */ jsx(Local, {
      href,
      children
    });
  };
}
function Markdown({ children, localLink = LinkText }) {
  const components = useMemo(() => ({ a: linkFor(localLink), img: ImageAlt }), [localLink]);
  return /* @__PURE__ */ jsx("div", {
    className: "ui-markdown",
    children: /* @__PURE__ */ jsx(Streamdown, {
      mode: "static",
      controls: false,
      parseIncompleteMarkdown: false,
      skipHtml: true,
      rehypePlugins: noRehypePlugins,
      components,
      children
    })
  });
}
// packages/ui/src/picker.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hermes/plugin-sdk";
// packages/ui/src/row-list.tsx
import { Button as Button2, EmptyState } from "@hermes/plugin-sdk";

// packages/ui/src/states.tsx
import { Skeleton } from "@hermes/plugin-sdk";
// packages/ui/src/date-range-rules.ts
var dateRangeRules = [
  [".ui-date-range", "display:grid;grid-template-columns:1fr 1fr;gap:.5rem"]
];

// packages/ui/src/filter-bar-rules.ts
var filterBarRules = [
  [".ui-filter-bar", "display:flex;flex-direction:column;gap:.5rem;padding:0 .25rem .25rem"],
  [".ui-filter-bar-search", "display:flex;align-items:center;gap:.25rem"],
  [".ui-filter-bar-search>input", "flex:1;min-width:0"],
  [".ui-filter-panel", "display:flex;flex-direction:column;gap:.5rem"],
  [".ui-filter-panel[hidden]", "display:none"]
];

// packages/ui/src/icon-button-rules.ts
var iconButtonRules = [
  [".ui-icon-button", "position:relative;flex:none"],
  [
    ".ui-filter-dot",
    "position:absolute;top:.25rem;right:.25rem;width:.375rem;height:.375rem;border-radius:50%;background:var(--portal-text-brand,var(--ui-accent))"
  ]
];

// packages/ui/src/markdown-rules.ts
var brand = "var(--portal-text-brand,var(--ui-accent))";
var semibold = "font-weight:var(--portal-weight-semibold,600)";
var headings = [
  ["h1", "font-size:1.875rem;line-height:2.25rem"],
  ["h2", "font-size:1.5rem;line-height:2rem"],
  ["h3", "font-size:1.25rem;line-height:1.75rem"],
  ["h4", "font-size:1.125rem;line-height:1.75rem"],
  ["h5", "font-size:1rem;line-height:1.5rem"],
  ["h6", "font-size:var(--portal-type-body-size,.875rem);line-height:1.25rem"]
];
var markdownRules = [
  [
    ".ui-markdown",
    "color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem);line-height:1.25rem"
  ],
  [".ui-markdown>*>*", "margin-block:0 1rem"],
  [".ui-markdown :is(h1,h2,h3,h4,h5,h6)", `margin-block:1.5rem .5rem;${semibold}`],
  ...headings.map(([level, declarations]) => [`.ui-markdown ${level}`, declarations]),
  [".ui-markdown hr", "margin-block:1.5rem"],
  [".ui-markdown>*>:first-child", "margin-top:0"],
  [".ui-markdown>*>:last-child", "margin-bottom:0"],
  [".ui-markdown :is(ul,ol)", "padding:0;list-style-position:outside"],
  [".ui-markdown ul", "list-style-type:disc"],
  [".ui-markdown ol", "list-style-type:decimal"],
  [".ui-markdown li", "padding-block:.25rem"],
  [".ui-markdown strong", semibold],
  [
    ".ui-markdown blockquote",
    "padding-left:1rem;color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-style:italic"
  ],
  [
    ".ui-markdown :not(pre)>code",
    "padding:.125rem .375rem;border-radius:.25rem;font-family:var(--portal-font-mono,monospace);font-size:var(--portal-type-body-size,.875rem)"
  ],
  [".ui-markdown :is(th,td)", "padding:.5rem 1rem;font-size:var(--portal-type-body-size,.875rem)"],
  [".ui-markdown th", `text-align:left;white-space:nowrap;${semibold}`],
  [
    ".ui-markdown-link",
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`
  ],
  [
    ".ui-markdown-link:hover",
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`
  ]
];

// packages/ui/src/page-tabs-rules.ts
var divider = "var(--portal-stroke-divider,var(--ui-stroke-secondary))";
var pageTabsRules = [
  [".portal-page-tabs", `display:flex;border-bottom:1px solid ${divider}`, "fallback"],
  [".portal-page-tabs-list", "display:flex;gap:1.5rem", "fallback"],
  [
    ".portal-page-tabs-list>[role=tab]",
    "height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer",
    "fallback"
  ],
  [
    ".portal-page-tabs-list>[aria-selected=true]",
    "border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:var(--portal-weight-medium,500)",
    "fallback"
  ],
  [".portal-page-tab-content", "display:inline-flex;gap:.375rem", "fallback"],
  [".portal-page-tab-label", "white-space:nowrap", "fallback"]
];

// packages/ui/src/picker-rules.ts
var pickerRules = [
  [".ui-picker", "display:flex;align-items:center;gap:.5rem"],
  [
    ".ui-picker-label",
    "color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem)"
  ],
  [".ui-picker-trigger", "min-width:9rem;max-width:16rem"]
];

// packages/ui/src/row-list-rules.ts
var selected = "var(--portal-surface-selected,var(--ui-row-active-background))";
var rowListRules = [
  [".ui-rows", "display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none"],
  [
    ".ui-rows[aria-busy=true]>li>button",
    "opacity:.6;transition:opacity var(--portal-motion-base,.2s)"
  ],
  [
    ".ui-row",
    "display:flex;flex-direction:column;gap:.25rem;width:100%;padding:.5rem .625rem;border:0;border-radius:var(--portal-radius-control,.375rem);background:none;color:inherit;font:inherit;text-align:left"
  ],
  ["button.ui-row", "cursor:pointer"],
  [
    "button.ui-row:hover",
    "background:var(--portal-surface-row-hover,var(--ui-row-hover-background))"
  ],
  [".ui-row[aria-current=true]", `background:${selected}`],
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
    "display:flex;flex-direction:column;gap:.5rem;min-height:0;overflow:auto;padding:.75rem .5rem;border-right:1px solid var(--ui-stroke-secondary)"
  ],
  [".ui-detail", "min-width:0;overflow:auto;padding:1rem 1.5rem"]
];

// packages/ui/src/states-rules.ts
var statesRules = [
  [".ui-status", "margin:0;padding:1rem 0;color:var(--portal-text-danger,var(--ui-red))"],
  [
    ".ui-placeholder",
    "display:flex;flex-direction:column;gap:1.25rem;max-width:56rem;opacity:.6;transition:opacity var(--portal-motion-base,.2s)"
  ],
  [".ui-skeleton-title", "height:.875rem;width:70%;margin-block:.0625rem"],
  [".ui-skeleton-meta", "height:.625rem;width:55%;margin-block:.0625rem"]
];

// packages/ui/src/top-bar-rules.ts
var topBarRules = [
  [
    ".ui-top-bar",
    "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;min-height:calc(3.25rem + 1px);padding:0 1rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))"
  ],
  [".ui-top-bar-start", "display:flex;align-items:center;gap:1.5rem"],
  [".ui-top-bar-title", "margin:0;white-space:nowrap"],
  [".ui-top-bar .portal-page-tabs", "border-bottom:0"],
  [
    ".ui-top-bar-controls",
    "display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.5rem"
  ]
];

// packages/ui/src/styles.ts
var ruleGroups = [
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
function uiStyles(rootClass) {
  return ruleGroups.flat().map(([selector, declarations, weight]) => weight === "fallback" ? `:where(${rootClass}) :where(${selector}){${declarations}}` : `${rootClass} ${selector}{${declarations}}`).join(`
`);
}
// plugins/wiki-browser/src/styles.ts
var wikiStyles = `
${uiStyles(".wiki-browser")}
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
`;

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

// plugins/wiki-browser/src/file-browser.tsx
import { Input as Input3 } from "@hermes/plugin-sdk";
import { useState as useState2 } from "react";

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
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
function FileBrowser({
  files,
  selected,
  select,
  folder,
  setFolder
}) {
  const [query, setQuery] = useState2("");
  const searching = query.trim() !== "";
  const rows = fileRows(files, folder, query);
  return /* @__PURE__ */ jsxs("nav", {
    "aria-label": "Wiki files",
    className: "wiki-browser-files",
    children: [
      /* @__PURE__ */ jsx2(Input3, {
        type: "search",
        "aria-label": "Find a wiki file",
        placeholder: "Find a file…",
        value: query,
        onChange: (event) => {
          setQuery(event.target.value);
        }
      }),
      !searching && folder && /* @__PURE__ */ jsx2("button", {
        type: "button",
        className: "wiki-browser-row",
        onClick: () => {
          setFolder(parentFolder(folder));
        },
        children: "↑ Parent folder"
      }),
      rows.length === 0 && /* @__PURE__ */ jsx2("p", {
        className: "wiki-browser-muted",
        children: "No files found."
      }),
      /* @__PURE__ */ jsx2("ul", {
        className: "wiki-browser-list",
        children: rows.map((row) => /* @__PURE__ */ jsx2("li", {
          children: /* @__PURE__ */ jsx2("button", {
            type: "button",
            "aria-current": row.path === selected ? "true" : undefined,
            className: "wiki-browser-row",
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

// plugins/wiki-browser/src/wiki-markdown.tsx
import { createContext, useContext } from "react";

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
import { jsx as jsx3 } from "react/jsx-runtime";
var NoteLinksContext = createContext({
  current: "",
  files: [],
  openNote: () => {}
});
function NoteLink({ href, children }) {
  const { current, files, openNote } = useContext(NoteLinksContext);
  const note = resolveNote(href, current, files);
  if (note === undefined)
    return /* @__PURE__ */ jsx3("span", {
      children
    });
  return /* @__PURE__ */ jsx3("button", {
    type: "button",
    className: "wiki-browser-link",
    onClick: () => {
      openNote(note);
    },
    children
  });
}
function WikiMarkdown({ markdown, ...links }) {
  return /* @__PURE__ */ jsx3(NoteLinksContext.Provider, {
    value: links,
    children: /* @__PURE__ */ jsx3(Markdown, {
      localLink: NoteLink,
      children: rewriteWikilinks(stripFrontmatter(markdown))
    })
  });
}

// plugins/wiki-browser/src/note-view.tsx
import { jsx as jsx4, jsxs as jsxs2 } from "react/jsx-runtime";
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
function NoteStatus({ note }) {
  if (note !== undefined && "error" in note)
    return /* @__PURE__ */ jsx4("p", {
      role: "alert",
      children: note.error
    });
  return /* @__PURE__ */ jsx4("p", {
    role: "status",
    children: "Loading note…"
  });
}
function NoteView({ note, selected, files, openNote }) {
  if (selected === undefined) {
    return /* @__PURE__ */ jsx4("article", {
      "aria-label": "Wiki note",
      className: "wiki-browser-note",
      children: /* @__PURE__ */ jsx4("p", {
        children: "There are no committed Markdown files in this vault yet."
      })
    });
  }
  return /* @__PURE__ */ jsx4("article", {
    "aria-label": "Wiki note",
    className: "wiki-browser-note",
    children: note !== undefined && "data" in note ? /* @__PURE__ */ jsxs2("div", {
      className: "wiki-browser-note-body",
      children: [
        /* @__PURE__ */ jsxs2("div", {
          className: "wiki-browser-note-bar",
          children: [
            /* @__PURE__ */ jsx4("span", {
              className: "wiki-browser-path",
              children: selected
            }),
            /* @__PURE__ */ jsx4("button", {
              type: "button",
              className: "wiki-browser-control",
              onClick: () => {
                downloadMarkdown(selected, note.data);
              },
              children: "Download Markdown"
            })
          ]
        }),
        /* @__PURE__ */ jsx4(WikiMarkdown, {
          markdown: note.data,
          current: selected,
          files,
          openNote
        })
      ]
    }) : /* @__PURE__ */ jsx4(NoteStatus, {
      note
    })
  });
}

// plugins/wiki-browser/src/setup-notice.tsx
import { useId as useId2 } from "react";
import { jsx as jsx5, jsxs as jsxs3 } from "react/jsx-runtime";
function SetupNotice({ setup }) {
  const title = useId2();
  return /* @__PURE__ */ jsxs3("section", {
    "aria-labelledby": title,
    className: "wiki-browser-setup",
    children: [
      /* @__PURE__ */ jsx5("h2", {
        id: title,
        className: "wiki-browser-setup-title",
        children: setup.title
      }),
      /* @__PURE__ */ jsxs3("p", {
        className: "wiki-browser-muted",
        children: [
          "Wiki path: ",
          /* @__PURE__ */ jsx5("code", {
            className: "wiki-browser-setup-path",
            children: setup.path
          })
        ]
      }),
      /* @__PURE__ */ jsx5("ol", {
        className: "wiki-browser-setup-steps",
        children: setup.steps.map((step) => /* @__PURE__ */ jsxs3("li", {
          children: [
            /* @__PURE__ */ jsx5("p", {
              className: "wiki-browser-setup-text",
              children: step.text
            }),
            step.command === undefined ? undefined : /* @__PURE__ */ jsx5("pre", {
              className: "wiki-browser-setup-command",
              children: /* @__PURE__ */ jsx5("code", {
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
import { useEffect, useState as useState3 } from "react";
function errorMessage(error) {
  return error instanceof Error && error.message ? error.message : "The wiki could not be loaded.";
}
function useWikiRequest(rest, path, refresh, parse) {
  const [settled, setSettled] = useState3();
  useEffect(() => {
    if (!path)
      return;
    let current = true;
    const settle = (response) => {
      if (current)
        setSettled({ path, refresh, response });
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
  }, [rest, path, refresh, parse]);
  return settled?.path === path && settled.refresh === refresh ? settled.response : undefined;
}

// plugins/wiki-browser/src/wiki-page.tsx
import { jsx as jsx6, jsxs as jsxs4 } from "react/jsx-runtime";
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
function ListingStatus({ listing }) {
  if (listing !== undefined && "error" in listing) {
    return /* @__PURE__ */ jsx6("p", {
      role: "alert",
      className: "wiki-browser-status",
      children: listing.error
    });
  }
  return /* @__PURE__ */ jsx6("p", {
    role: "status",
    className: "wiki-browser-status",
    children: "Loading wiki…"
  });
}
function useNavigation() {
  const [selection, setSelection] = useState4();
  const [folder, setFolder] = useState4("");
  const openNote = (path) => {
    setSelection(path);
    setFolder(folderOf(path));
  };
  return { selection, folder, setFolder, openNote };
}
function Vault({ rest, files, refresh, navigation }) {
  const { selection, folder, setFolder, openNote } = navigation;
  const selected = chooseNote(selection, files);
  const note = useWikiRequest(rest, notePath(selected), refresh, parseNote);
  return /* @__PURE__ */ jsxs4("div", {
    className: "wiki-browser-body",
    children: [
      /* @__PURE__ */ jsx6(FileBrowser, {
        files,
        selected,
        select: openNote,
        folder,
        setFolder
      }),
      /* @__PURE__ */ jsx6(NoteView, {
        note,
        selected,
        files,
        openNote
      }, selected)
    ]
  });
}
function Listing({ rest, listing, refresh, navigation }) {
  if (listing === undefined || "error" in listing)
    return /* @__PURE__ */ jsx6(ListingStatus, {
      listing
    });
  if ("setup" in listing.data)
    return /* @__PURE__ */ jsx6(SetupNotice, {
      setup: listing.data.setup
    });
  return /* @__PURE__ */ jsx6(Vault, {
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
  return /* @__PURE__ */ jsxs4("section", {
    className: "wiki-browser",
    children: [
      /* @__PURE__ */ jsxs4("header", {
        className: "wiki-browser-header",
        children: [
          /* @__PURE__ */ jsx6("h1", {
            className: "wiki-browser-title",
            children: "Wiki"
          }),
          /* @__PURE__ */ jsx6("button", {
            type: "button",
            className: "wiki-browser-control",
            onClick: () => {
              setRefresh((value) => value + 1);
            },
            children: "Refresh"
          })
        ]
      }),
      /* @__PURE__ */ jsx6(Listing, {
        rest,
        listing,
        refresh,
        navigation
      })
    ]
  });
}

// plugins/wiki-browser/src/plugin.tsx
import { jsx as jsx7 } from "react/jsx-runtime";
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
      { id: "page", area: ROUTES_AREA, data: { path }, render: () => /* @__PURE__ */ jsx7(WikiPage, {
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
