// plugins/honcho-browser/src/plugin.tsx
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

// plugins/honcho-browser/src/location.ts
import { host } from "@hermes/plugin-sdk";
import { useEffect, useState } from "react";
var MEMORY_PATH = "/memory";
var TABS = ["profile", "sessions", "conclusions", "dreams", "search"];
var SESSIONS_VIEW = ["scope", "from", "to", "q", "session", "message"];
var SESSIONS_PREFIX = "sessions.";
var CONCLUSIONS_VIEW = ["direction", "level", "session", "from", "to", "q", "conclusion"];
var CONCLUSIONS_PREFIX = "conclusions.";
var DREAMS_VIEW = ["direction", "type", "from", "to", "q", "dream"];
var DREAMS_PREFIX = "dreams.";
var SEARCH_VIEW = ["q", "session", "scope", "from", "to", "limit"];
var SEARCH_PREFIX = "search.";
var SAVED_VIEW = "honcho-browser:view";
function viewOf(params, names, prefix) {
  const view = {};
  for (const name of names) {
    const value = params.get(`${prefix}${name}`);
    if (value !== null && value !== "")
      view[name] = value;
  }
  return view;
}
function setView(params, view, names, prefix) {
  for (const name of names) {
    const value = view[name];
    if (value !== undefined && value !== "")
      params.set(`${prefix}${name}`, value);
  }
}
function parse(query) {
  const params = new URLSearchParams(query);
  return {
    workspace: params.get("workspace") ?? undefined,
    peer: params.get("peer") ?? undefined,
    tab: TABS.find((tab) => tab === params.get("tab")) ?? "sessions",
    sessions: {
      ...viewOf(params, SESSIONS_VIEW, ""),
      ...viewOf(params, SESSIONS_VIEW, SESSIONS_PREFIX)
    },
    conclusions: viewOf(params, CONCLUSIONS_VIEW, CONCLUSIONS_PREFIX),
    dreams: viewOf(params, DREAMS_VIEW, DREAMS_PREFIX),
    search: viewOf(params, SEARCH_VIEW, SEARCH_PREFIX)
  };
}
function viewQuery(location) {
  const params = new URLSearchParams;
  if (location.workspace !== undefined)
    params.set("workspace", location.workspace);
  if (location.peer !== undefined)
    params.set("peer", location.peer);
  params.set("tab", location.tab);
  setView(params, location.sessions, SESSIONS_VIEW, SESSIONS_PREFIX);
  setView(params, location.conclusions, CONCLUSIONS_VIEW, CONCLUSIONS_PREFIX);
  setView(params, location.dreams, DREAMS_VIEW, DREAMS_PREFIX);
  setView(params, location.search, SEARCH_VIEW, SEARCH_PREFIX);
  return params.toString();
}
function saved() {
  try {
    return window.localStorage.getItem(SAVED_VIEW) ?? undefined;
  } catch {
    return;
  }
}
function save(location) {
  try {
    window.localStorage.setItem(SAVED_VIEW, viewQuery(location));
  } catch {}
}
var href = (location) => `${MEMORY_PATH}?${viewQuery(location)}`;
function replace(path) {
  const state = window.history.state;
  window.history.replaceState(state, "", `#${path}`);
  window.dispatchEvent(new PopStateEvent("popstate", { state }));
}
function read() {
  const { hash } = window.location;
  const fromUrl = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  const restored = fromUrl ? undefined : saved();
  const location = parse(fromUrl || (restored ?? ""));
  if (restored !== undefined)
    replace(href(location));
  return location;
}
function useMemoryLocation() {
  const [location, setLocation] = useState(read);
  useEffect(() => {
    const update = () => {
      setLocation(read());
    };
    window.addEventListener("hashchange", update);
    return () => {
      window.removeEventListener("hashchange", update);
    };
  }, []);
  useEffect(() => {
    save(location);
  }, [location]);
  const go = (next, mode = "push") => {
    setLocation(next);
    if (mode === "replace")
      replace(href(next));
    else
      host.navigate(href(next));
  };
  return [location, go];
}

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
  return /* @__PURE__ */ jsx(Streamdown, {
    mode: "static",
    controls: false,
    parseIncompleteMarkdown: false,
    skipHtml: true,
    rehypePlugins: noRehypePlugins,
    components,
    children
  });
}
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
var markdownRules = [
  [
    ".ui-markdown-link",
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`
  ],
  [
    ".ui-markdown-link:hover",
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`
  ]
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

// packages/ui/src/styles.ts
var ruleGroups = [
  dateRangeRules,
  filterBarRules,
  iconButtonRules,
  markdownRules,
  pickerRules
];
function uiStyles(rootClass) {
  return ruleGroups.flat().map(([selector, declarations]) => `${rootClass} ${selector}{${declarations}}`).join(`
`);
}
// packages/ui/src/date-range.tsx
import { Input } from "@hermes/plugin-sdk";
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
function DateRange({ from, to, set }) {
  return /* @__PURE__ */ jsxs("div", {
    className: "ui-date-range",
    children: [
      /* @__PURE__ */ jsx2(Input, {
        type: "date",
        "aria-label": "From",
        value: from ?? "",
        max: to,
        onChange: (event) => {
          set("from", event.currentTarget.value);
        }
      }),
      /* @__PURE__ */ jsx2(Input, {
        type: "date",
        "aria-label": "To",
        value: to ?? "",
        min: from,
        onChange: (event) => {
          set("to", event.currentTarget.value);
        }
      })
    ]
  });
}
// packages/ui/src/filter-bar.tsx
import { useId } from "react";

// packages/ui/src/icon-button.tsx
import { Button, Codicon } from "@hermes/plugin-sdk";
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
function IconButton({
  icon,
  label,
  title = label,
  onClick,
  expanded,
  controls,
  children
}) {
  return /* @__PURE__ */ jsxs2(Button, {
    variant: "ghost",
    size: "sm",
    "aria-label": label,
    title,
    "aria-expanded": expanded,
    "aria-controls": controls,
    className: "ui-icon-button",
    onClick,
    children: [
      /* @__PURE__ */ jsx3(Codicon, {
        name: icon,
        "aria-hidden": "true"
      }),
      children
    ]
  });
}
function RefreshButton({ refresh }) {
  return /* @__PURE__ */ jsx3(IconButton, {
    icon: "refresh",
    label: "Refresh",
    onClick: refresh
  });
}
function FilterToggle({ open, toggle, active, controls }) {
  const hiddenFilters = !open && active;
  return /* @__PURE__ */ jsx3(IconButton, {
    icon: "filter",
    label: hiddenFilters ? "Filters (some set)" : "Filters",
    title: "Filters",
    expanded: open,
    controls,
    onClick: () => {
      toggle(!open);
    },
    children: hiddenFilters ? /* @__PURE__ */ jsx3("span", {
      "aria-hidden": "true",
      className: "ui-filter-dot"
    }) : undefined
  });
}

// packages/ui/src/search-input.tsx
import { Input as Input2 } from "@hermes/plugin-sdk";
import { jsx as jsx4 } from "react/jsx-runtime";
function SearchInput({
  label,
  placeholder,
  value,
  change,
  submit
}) {
  return /* @__PURE__ */ jsx4(Input2, {
    type: "search",
    "aria-label": label,
    placeholder,
    value: value ?? "",
    onChange: (event) => {
      change(event.currentTarget.value);
    },
    onKeyDown: (event) => {
      if (event.key === "Enter")
        submit?.();
    }
  });
}

// packages/ui/src/stored-flag.ts
import { useState as useState2 } from "react";
function stored(key) {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}
function store(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {}
}
function useStoredFlag(key) {
  const [value, setValue] = useState2(() => stored(key));
  const set = (next) => {
    setValue(next);
    store(key, next);
  };
  return [value, set];
}

// packages/ui/src/filter-bar.tsx
import { jsx as jsx5, jsxs as jsxs3 } from "react/jsx-runtime";
function FilterBar({
  label,
  searchLabel,
  placeholder,
  q,
  search,
  submit,
  active,
  panelKey,
  children
}) {
  const panelId = useId();
  const [open, setOpen] = useStoredFlag(panelKey);
  return /* @__PURE__ */ jsxs3("div", {
    role: "search",
    "aria-label": label,
    className: "ui-filter-bar",
    children: [
      /* @__PURE__ */ jsxs3("div", {
        className: "ui-filter-bar-search",
        children: [
          /* @__PURE__ */ jsx5(SearchInput, {
            label: searchLabel,
            placeholder,
            value: q,
            change: search,
            submit
          }),
          /* @__PURE__ */ jsx5(FilterToggle, {
            open,
            toggle: setOpen,
            active,
            controls: panelId
          })
        ]
      }),
      /* @__PURE__ */ jsx5("div", {
        id: panelId,
        hidden: !open,
        className: "ui-filter-panel",
        children
      })
    ]
  });
}
// packages/ui/src/picker.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hermes/plugin-sdk";
import { jsx as jsx6, jsxs as jsxs4 } from "react/jsx-runtime";
function Picker({ label, value, choices, pick }) {
  return /* @__PURE__ */ jsxs4("div", {
    role: "group",
    "aria-label": label,
    className: "ui-picker",
    children: [
      /* @__PURE__ */ jsx6("span", {
        "aria-hidden": "true",
        className: "ui-picker-label",
        children: label
      }),
      /* @__PURE__ */ jsxs4(Select, {
        value: value ?? "",
        onValueChange: pick,
        disabled: choices.length === 0,
        children: [
          /* @__PURE__ */ jsx6(SelectTrigger, {
            "aria-label": label,
            className: "ui-picker-trigger",
            children: /* @__PURE__ */ jsx6(SelectValue, {
              placeholder: "…"
            })
          }),
          /* @__PURE__ */ jsx6(SelectContent, {
            children: choices.map((choice) => /* @__PURE__ */ jsx6(SelectItem, {
              value: choice.value,
              children: choice.label
            }, choice.value))
          })
        ]
      })
    ]
  });
}
var ALL_CHOICE = "all";
var tagged = (value) => `=${value}`;
function FilterPicker({
  label,
  value,
  allLabel,
  choices,
  pick
}) {
  return /* @__PURE__ */ jsx6(Picker, {
    label,
    value: value === undefined ? ALL_CHOICE : tagged(value),
    choices: [
      { value: ALL_CHOICE, label: allLabel },
      ...choices.map((choice) => ({ value: tagged(choice.value), label: choice.label }))
    ],
    pick: (picked) => {
      pick(picked === ALL_CHOICE ? undefined : picked.slice(1));
    }
  });
}
// plugins/honcho-browser/src/api.ts
function field(data, name) {
  const entries = typeof data === "object" && data !== null ? Object.entries(data) : [];
  return entries.find(([key]) => key === name)?.[1];
}
function optionalText(value) {
  return typeof value === "string" && value ? value : undefined;
}
function list(data, name) {
  const items = field(data, name);
  if (!Array.isArray(items))
    throw new TypeError(`The backend sent no list of ${name}.`);
  return items;
}
function parseWorkspaces(data) {
  return list(data, "workspaces").map((entry) => {
    const key = field(entry, "key");
    const label = field(entry, "label");
    if (typeof key !== "string" || typeof label !== "string") {
      throw new TypeError("The backend sent a malformed workspace.");
    }
    return { key, label, defaultPeer: optionalText(field(entry, "defaultPeer")) };
  });
}
function text(entry, name, what) {
  const value = field(entry, name);
  if (typeof value !== "string")
    throw new TypeError(`The backend sent a malformed ${what}.`);
  return value;
}
function page(data, name, read) {
  return {
    items: list(data, name).map((entry) => read(entry)),
    nextCursor: optionalText(field(data, "nextCursor"))
  };
}
function parsePeers(data) {
  return page(data, "peers", (peer) => text(peer, "id", "peer"));
}
function parseScopes(data) {
  return list(data, "scopes").map((scope) => {
    if (typeof scope !== "string")
      throw new TypeError("The backend sent a malformed scope.");
    return scope;
  });
}
function parseSessions(data) {
  return page(data, "sessions", (session) => ({
    id: text(session, "id", "session"),
    createdAt: text(session, "createdAt", "session"),
    title: optionalText(field(session, "title"))
  }));
}
function parseSummaries(data) {
  return new Map(list(data, "summaries").map((entry) => [
    text(entry, "id", "summary"),
    optionalText(field(entry, "short"))
  ]));
}
function parseConclusions(data) {
  return page(data, "conclusions", conclusionRow);
}
function conclusionRow(entry) {
  return {
    id: text(entry, "id", "conclusion"),
    content: text(entry, "content", "conclusion"),
    level: text(entry, "level", "conclusion"),
    observer: text(entry, "observer", "conclusion"),
    observed: text(entry, "observed", "conclusion"),
    sessionId: optionalText(field(entry, "sessionId")),
    createdAt: text(entry, "createdAt", "conclusion")
  };
}
function premise(entry) {
  const content = field(entry, "content");
  return {
    id: text(entry, "id", "premise"),
    found: content === null ? undefined : { content: text(entry, "content", "premise"), level: text(entry, "level", "premise") }
  };
}
function citedMessage(entry) {
  const content = field(entry, "content");
  return {
    id: text(entry, "id", "message"),
    sessionId: text(entry, "sessionId", "message"),
    found: content === null ? undefined : message(entry)
  };
}
function parseConclusionDetail(data) {
  const conclusion = field(data, "conclusion");
  const timesDerived = field(conclusion, "timesDerived");
  if (typeof timesDerived !== "number")
    throw new TypeError("The backend sent a malformed conclusion.");
  return {
    conclusion: { ...conclusionRow(conclusion), timesDerived },
    premises: list(data, "premises").map((entry) => premise(entry)),
    messages: list(data, "messages").map((entry) => citedMessage(entry))
  };
}
function message(entry) {
  return {
    id: text(entry, "id", "message"),
    peer: text(entry, "peer", "message"),
    content: text(entry, "content", "message"),
    createdAt: text(entry, "createdAt", "message")
  };
}
function sessionDetail(data) {
  const session = field(data, "session");
  if (session === undefined)
    return;
  const summaries = field(data, "summaries");
  return {
    id: text(session, "id", "session"),
    createdAt: text(session, "createdAt", "session"),
    short: optionalText(field(summaries, "short")),
    long: optionalText(field(summaries, "long")),
    members: list(data, "members").map((member) => {
      if (typeof member !== "string")
        throw new TypeError("The backend sent a malformed member.");
      return member;
    })
  };
}
function parseSessionPage(data) {
  return { ...page(data, "messages", message), detail: sessionDetail(data) };
}
function count(entry, name) {
  const value = field(entry, name);
  if (typeof value !== "number")
    throw new TypeError("The backend sent a malformed dream run.");
  return value;
}
function dreamRow(entry) {
  return {
    id: text(entry, "id", "dream run"),
    type: optionalText(field(entry, "type")),
    observer: text(entry, "observer", "dream run"),
    observed: text(entry, "observed", "dream run"),
    status: text(entry, "status", "dream run"),
    startedAt: text(entry, "startedAt", "dream run"),
    created: count(entry, "created"),
    removed: count(entry, "removed")
  };
}
function parseDreams(data) {
  return page(data, "dreams", dreamRow);
}
var DREAM_STATUSES = ["current", "removed", "unavailable"];
function dreamConclusion(entry) {
  const status = DREAM_STATUSES.find((known) => known === field(entry, "status"));
  if (status === undefined)
    throw new TypeError("The backend sent a malformed dream conclusion.");
  return {
    id: text(entry, "id", "dream conclusion"),
    content: optionalText(field(entry, "content")),
    level: optionalText(field(entry, "level")),
    status,
    removedInRun: optionalText(field(entry, "removedInRun"))
  };
}
function parseDreamDetail(data) {
  const dream = field(data, "dream");
  return {
    dream: {
      ...dreamRow(dream),
      trigger: optionalText(field(dream, "trigger")),
      finishedAt: optionalText(field(dream, "finishedAt"))
    },
    created: list(data, "created").map((entry) => ({
      conclusion: dreamConclusion(field(entry, "conclusion")),
      premises: list(entry, "premises").map((source) => dreamConclusion(source))
    })),
    removed: list(data, "removed").map((entry) => ({
      id: text(entry, "id", "removed conclusion"),
      content: text(entry, "content", "removed conclusion"),
      level: optionalText(field(entry, "level")),
      replacedBy: optionalText(field(entry, "replacedBy"))
    }))
  };
}
function parseSearchResults(data) {
  return list(data, "messages").map((entry) => {
    const { id, peer, content, createdAt } = message(entry);
    const sessionId = text(entry, "sessionId", "message");
    return { id, peer, content, createdAt, sessionId, title: optionalText(field(entry, "title")) };
  });
}
function parseProfile(data) {
  const representation = field(data, "representation");
  if (typeof representation !== "string") {
    throw new TypeError("The backend sent a malformed representation.");
  }
  return {
    card: list(data, "card").map((fact) => {
      if (typeof fact !== "string")
        throw new TypeError("The backend sent a malformed card.");
      return fact;
    }),
    representation
  };
}

// plugins/honcho-browser/src/backend.ts
var FAILED_RESPONSE = /^\d{3}: (?<body>[\s\S]*)$/u;
function detailOf(body) {
  try {
    const parsed = JSON.parse(body);
    const detail = typeof parsed === "object" && parsed !== null && "detail" in parsed ? parsed.detail : undefined;
    return typeof detail === "string" ? detail : body;
  } catch {
    return body;
  }
}
function errorMessage(error) {
  const message = error instanceof Error ? error.message : "";
  const body = FAILED_RESPONSE.exec(message)?.groups?.["body"];
  return (body === undefined ? message : detailOf(body)) || "Honcho could not be read.";
}
function createStore() {
  const listeners = new Set;
  let version = 0;
  let generation = 0;
  const id = crypto.randomUUID();
  const changed = () => {
    version += 1;
    for (const listener of listeners)
      listener();
  };
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    version: () => version,
    generation: () => generation,
    epoch: () => `${id}.${String(generation)}`,
    changed,
    refresh: () => {
      generation += 1;
      changed();
    }
  };
}
async function fetched(rest, path, parse) {
  try {
    return { data: parse(await rest(path)) };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
function resource(store, rest, parse) {
  const settled = new Map;
  const pending = new Map;
  const load = async (path, generation) => {
    const response = await fetched(rest, path, parse);
    if (pending.get(path) === generation)
      pending.delete(path);
    if (generation >= (settled.get(path)?.generation ?? -1)) {
      settled.set(path, { response, generation });
      store.changed();
    }
  };
  return {
    read: (path) => {
      const entry = settled.get(path);
      return entry && { response: entry.response, fresh: entry.generation === store.generation() };
    },
    request: (path, generation) => {
      if (settled.get(path)?.generation === generation || pending.get(path) === generation)
        return;
      pending.set(path, generation);
      load(path, generation);
    }
  };
}
function submission(store, rest, parse) {
  let last;
  const superseded = (sent) => last !== sent;
  const load = async (sent) => {
    const response = await fetched(rest, sent.path, parse);
    if (superseded(sent))
      return;
    last = { path: sent.path, response, loading: false };
    store.changed();
  };
  return {
    last: () => last,
    submit: (path) => {
      last = { path, response: last?.response, loading: true };
      store.changed();
      load(last);
    }
  };
}
var backends = new WeakMap;
function backendFor(rest) {
  const known = backends.get(rest);
  if (known !== undefined)
    return known;
  const backend = createBackend(rest);
  backends.set(rest, backend);
  return backend;
}
function createBackend(rest) {
  const store = createStore();
  return {
    store,
    workspaces: resource(store, rest, parseWorkspaces),
    peers: resource(store, rest, parsePeers),
    scopes: resource(store, rest, parseScopes),
    sessions: resource(store, rest, parseSessions),
    summaries: resource(store, rest, parseSummaries),
    session: resource(store, rest, parseSessionPage),
    conclusions: resource(store, rest, parseConclusions),
    conclusion: resource(store, rest, parseConclusionDetail),
    dreams: resource(store, rest, parseDreams),
    dream: resource(store, rest, parseDreamDetail),
    search: submission(store, rest, parseSearchResults),
    profile: resource(store, rest, parseProfile)
  };
}

// plugins/honcho-browser/src/page-tabs.tsx
import { jsx as jsx7 } from "react/jsx-runtime";
var TAB_LABELS = {
  profile: "Profile",
  sessions: "Sessions",
  conclusions: "Conclusions",
  dreams: "Dreams",
  search: "Search"
};
var STEPS = {
  ArrowRight: (index) => (index + 1) % TABS.length,
  ArrowLeft: (index) => (index - 1 + TABS.length) % TABS.length,
  Home: () => 0,
  End: () => TABS.length - 1
};
var tabAt = (index) => TABS[index] ?? TABS[0];
function PageTabs({ value, onChange }) {
  const onKeyDown = (event) => {
    const step = STEPS[event.key];
    if (step === undefined)
      return;
    event.preventDefault();
    const next = tabAt(step(TABS.indexOf(value)));
    onChange(next);
    event.currentTarget.querySelector(`[data-tab-id="${next}"]`)?.focus();
  };
  return /* @__PURE__ */ jsx7("div", {
    className: "portal-page-tabs",
    "data-variant": "underline",
    children: /* @__PURE__ */ jsx7("div", {
      role: "tablist",
      "aria-label": "Memory pages",
      className: "portal-page-tabs-list",
      onKeyDown,
      children: TABS.map((tab) => /* @__PURE__ */ jsx7("button", {
        type: "button",
        role: "tab",
        "aria-selected": tab === value,
        tabIndex: tab === value ? 0 : -1,
        "data-tab-id": tab,
        onClick: () => {
          onChange(tab);
        },
        children: /* @__PURE__ */ jsx7("span", {
          className: "portal-page-tab-content",
          children: /* @__PURE__ */ jsx7("span", {
            className: "portal-page-tab-label",
            children: TAB_LABELS[tab]
          })
        })
      }, tab))
    })
  });
}

// plugins/honcho-browser/src/scope-bar.tsx
import { jsx as jsx8, jsxs as jsxs5 } from "react/jsx-runtime";
function ScopeBar(props) {
  return /* @__PURE__ */ jsxs5("div", {
    className: "honcho-browser-scope",
    children: [
      /* @__PURE__ */ jsx8(Picker, {
        label: "Workspace",
        value: props.workspace,
        choices: props.workspaces,
        pick: props.pickWorkspace
      }),
      /* @__PURE__ */ jsx8(Picker, {
        label: "Peer",
        value: props.peer,
        choices: props.peers,
        pick: props.pickPeer
      })
    ]
  });
}

// plugins/honcho-browser/src/request.ts
import { useEffect as useEffect2, useState as useState4, useSyncExternalStore } from "react";

// plugins/honcho-browser/src/last-ready.ts
import { useState as useState3 } from "react";
function useLastReady(value, ready) {
  const [kept, setKept] = useState3(value);
  if (ready && kept !== value)
    setKept(value);
  return ready ? value : kept;
}

// plugins/honcho-browser/src/request.ts
function useRequest(store, resource, toFetch) {
  useSyncExternalStore(store.subscribe, store.version);
  const generation = store.generation();
  useEffect2(() => {
    if (toFetch !== undefined)
      resource.request(toFetch, generation);
  }, [resource, toFetch, generation]);
}
function dataOf(response) {
  return response !== undefined && "data" in response ? response.data : undefined;
}
function errorOf(response) {
  return response !== undefined && "error" in response ? response.error : undefined;
}
function useResource(store, resource, path) {
  const cached = path ? resource.read(path) : undefined;
  useRequest(store, resource, path && !(cached?.fresh ?? false) ? path : undefined);
  return cached?.response;
}
function useDetail(store, resource, path) {
  const response = useResource(store, resource, path);
  const data = dataOf(response);
  return { detail: useLastReady(data, data !== undefined), error: errorOf(response) };
}
function pagePath(base, cursor) {
  return cursor === undefined ? base : `${base}&${new URLSearchParams({ cursor })}`;
}
var NOTHING = {
  first: undefined,
  items: [],
  error: undefined,
  toFetch: undefined,
  nextCursor: undefined,
  started: false
};
function walk(resource, base, count) {
  if (!base)
    return NOTHING;
  let first;
  const items = [];
  let toFetch;
  let cursor;
  for (let index = 0;index < count; index += 1) {
    const path = pagePath(base, cursor);
    const cached = resource.read(path);
    if (cached === undefined || !cached.fresh)
      toFetch ??= path;
    if (cached === undefined)
      return { first, items, error: undefined, toFetch, nextCursor: cursor, started: index > 0 };
    if ("error" in cached.response) {
      const { error } = cached.response;
      return { first, items, error, toFetch, nextCursor: undefined, started: true };
    }
    first ??= cached.response.data;
    items.push(...cached.response.data.items);
    cursor = cached.response.data.nextCursor;
    if (cursor === undefined)
      break;
  }
  return { first, items, error: undefined, toFetch, nextCursor: cursor, started: true };
}
function usePageCount(base, all) {
  const [counts, setCounts] = useState4({ base, count: 1 });
  const count = counts.base === base ? counts.count : 1;
  const more = () => {
    setCounts({ base, count: count + 1 });
  };
  return [all ? Infinity : count, more];
}
function usePages(store, resource, base, all = false) {
  const [count, more] = usePageCount(base, all);
  const current = walk(resource, base, count);
  const shownBase = useLastReady(base, current.started);
  const shown = shownBase === base ? current : walk(resource, shownBase, 1);
  useRequest(store, resource, current.toFetch);
  return {
    first: shown.first,
    items: shown.started ? shown.items : undefined,
    error: shown.error,
    current: current.started,
    loading: current.toFetch !== undefined,
    loadMore: current.nextCursor === undefined || all ? undefined : more
  };
}

// plugins/honcho-browser/src/scope.ts
function peersPath(workspace) {
  return workspace === undefined ? "" : `/peers?${new URLSearchParams({ workspace })}`;
}
function peerChoices(peers, peer) {
  const shown = peers ?? (peer === undefined ? [] : [peer]);
  return shown.map((id) => ({ value: id, label: id }));
}
function pickedWorkspace(workspaces, key) {
  return workspaces.find((w) => w.key === key) ?? workspaces[0];
}
function useScope(backend, location, go) {
  const listing = useResource(backend.store, backend.workspaces, "/workspaces");
  const workspaces = dataOf(listing) ?? [];
  const picked = pickedWorkspace(workspaces, location.workspace);
  const workspace = picked?.key;
  const peerList = usePages(backend.store, backend.peers, peersPath(workspace), true);
  const peers = peerList.current ? peerList.items : undefined;
  const peer = location.peer ?? picked?.defaultPeer ?? peers?.[0];
  return {
    scope: workspace === undefined || peer === undefined ? undefined : { workspace, peer },
    error: errorOf(listing) ?? peerList.error,
    bar: {
      workspace,
      workspaces: workspaces.map((w) => ({ value: w.key, label: w.label })),
      pickWorkspace: (key) => {
        go({
          ...location,
          workspace: key,
          peer: undefined,
          sessions: {},
          conclusions: {},
          dreams: {}
        });
      },
      peer,
      peers: peerChoices(peers, peer),
      pickPeer: (id) => {
        go({
          ...location,
          workspace,
          peer: id,
          sessions: { ...location.sessions, session: undefined },
          conclusions: { ...location.conclusions, session: undefined, conclusion: undefined },
          dreams: { ...location.dreams, dream: undefined }
        });
      }
    }
  };
}

// plugins/honcho-browser/src/conclusion-detail.tsx
import { Button as Button2, EmptyState } from "@hermes/plugin-sdk";

// plugins/honcho-browser/src/detail-status.tsx
import { Skeleton } from "@hermes/plugin-sdk";
import { jsx as jsx9, jsxs as jsxs6 } from "react/jsx-runtime";
function DetailPlaceholder({ error }) {
  if (error !== undefined) {
    return /* @__PURE__ */ jsx9("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: error
    });
  }
  return /* @__PURE__ */ jsxs6("div", {
    "aria-busy": "true",
    className: "honcho-browser-session",
    children: [
      /* @__PURE__ */ jsx9(Skeleton, {
        className: "honcho-browser-skeleton-title"
      }),
      /* @__PURE__ */ jsx9(Skeleton, {
        className: "honcho-browser-skeleton-meta"
      })
    ]
  });
}

// plugins/honcho-browser/src/dates.ts
var DATE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short"
});
var DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

// plugins/honcho-browser/src/conclusion-detail.tsx
import { jsx as jsx10, jsxs as jsxs7 } from "react/jsx-runtime";
var UNAVAILABLE = "Unavailable: Honcho no longer has it.";
function Premises({
  premises,
  pick
}) {
  if (premises.length === 0)
    return;
  return /* @__PURE__ */ jsxs7("section", {
    "aria-label": "Premises",
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx10("h3", {
        className: "honcho-browser-heading",
        children: "Premises"
      }),
      /* @__PURE__ */ jsx10("ul", {
        className: "honcho-browser-rows",
        children: premises.map(({ id, found }) => /* @__PURE__ */ jsx10("li", {
          children: found === undefined ? /* @__PURE__ */ jsx10("p", {
            className: "honcho-browser-row honcho-browser-row-meta",
            children: UNAVAILABLE
          }) : /* @__PURE__ */ jsxs7("button", {
            type: "button",
            className: "honcho-browser-row",
            onClick: () => {
              pick(id);
            },
            children: [
              /* @__PURE__ */ jsx10("span", {
                className: "honcho-browser-row-head",
                children: /* @__PURE__ */ jsx10("span", {
                  className: "honcho-browser-badge",
                  "data-level": found.level,
                  children: found.level
                })
              }),
              /* @__PURE__ */ jsx10("span", {
                className: "honcho-browser-text",
                children: found.content
              })
            ]
          })
        }, id))
      })
    ]
  });
}
function Source({
  message,
  openSession
}) {
  const { found } = message;
  if (found === undefined) {
    return /* @__PURE__ */ jsxs7("article", {
      className: "honcho-browser-message",
      children: [
        /* @__PURE__ */ jsx10("header", {
          className: "honcho-browser-row-meta",
          children: message.sessionId
        }),
        /* @__PURE__ */ jsx10("p", {
          className: "honcho-browser-row-meta",
          children: UNAVAILABLE
        })
      ]
    });
  }
  return /* @__PURE__ */ jsxs7("article", {
    className: "honcho-browser-message",
    children: [
      /* @__PURE__ */ jsxs7("header", {
        className: "honcho-browser-row-meta",
        children: [
          /* @__PURE__ */ jsx10("span", {
            className: "honcho-browser-row-title",
            children: found.peer
          }),
          " ",
          /* @__PURE__ */ jsx10("time", {
            dateTime: found.createdAt,
            children: DATE_TIME.format(new Date(found.createdAt))
          })
        ]
      }),
      /* @__PURE__ */ jsx10("p", {
        className: "honcho-browser-text",
        children: found.content
      }),
      /* @__PURE__ */ jsx10(Button2, {
        variant: "link",
        size: "sm",
        className: "honcho-browser-open",
        onClick: () => {
          openSession(message.sessionId, message.id);
        },
        children: "Open in session"
      })
    ]
  });
}
function Sources({
  messages,
  openSession
}) {
  return /* @__PURE__ */ jsxs7("section", {
    "aria-label": "Source messages",
    className: "honcho-browser-messages",
    children: [
      /* @__PURE__ */ jsx10("h3", {
        className: "honcho-browser-heading",
        children: "Source messages"
      }),
      messages.length === 0 ? /* @__PURE__ */ jsx10(EmptyState, {
        title: "No source messages",
        description: "Honcho recorded none for it."
      }) : messages.map((message) => /* @__PURE__ */ jsx10(Source, {
        message,
        openSession
      }, `${message.sessionId}/${message.id}`))
    ]
  });
}
function ConclusionDetailView({
  backend,
  workspace,
  conclusion,
  pick,
  openSession
}) {
  const path = `/conclusion?${new URLSearchParams({ workspace, id: conclusion })}`;
  const { detail, error } = useDetail(backend.store, backend.conclusion, path);
  if (error !== undefined || detail === undefined)
    return /* @__PURE__ */ jsx10(DetailPlaceholder, {
      error
    });
  const shown = detail.conclusion;
  return /* @__PURE__ */ jsxs7("div", {
    className: "honcho-browser-session",
    "aria-busy": shown.id !== conclusion,
    children: [
      /* @__PURE__ */ jsxs7("header", {
        className: "honcho-browser-block",
        children: [
          /* @__PURE__ */ jsxs7("p", {
            className: "honcho-browser-row-head",
            children: [
              /* @__PURE__ */ jsx10("span", {
                className: "honcho-browser-badge",
                "data-level": shown.level,
                children: shown.level
              }),
              /* @__PURE__ */ jsxs7("span", {
                className: "honcho-browser-row-meta",
                children: [
                  shown.observer,
                  " → ",
                  shown.observed
                ]
              }),
              /* @__PURE__ */ jsx10("time", {
                className: "honcho-browser-row-date",
                dateTime: shown.createdAt,
                children: DATE_TIME.format(new Date(shown.createdAt))
              })
            ]
          }),
          /* @__PURE__ */ jsx10("h2", {
            className: "honcho-browser-title honcho-browser-text",
            children: shown.content
          }),
          /* @__PURE__ */ jsxs7("p", {
            className: "honcho-browser-row-meta",
            children: [
              "Derived ",
              shown.timesDerived,
              " ",
              shown.timesDerived === 1 ? "time" : "times"
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx10(Premises, {
        premises: detail.premises,
        pick
      }),
      /* @__PURE__ */ jsx10(Sources, {
        messages: detail.messages,
        openSession
      })
    ]
  });
}
function ConclusionPane({
  workspace,
  conclusion,
  ...links
}) {
  if (conclusion === undefined || workspace === undefined) {
    return /* @__PURE__ */ jsx10(EmptyState, {
      title: "No conclusion selected",
      description: "Pick a conclusion to read it."
    });
  }
  return /* @__PURE__ */ jsx10(ConclusionDetailView, {
    workspace,
    conclusion,
    ...links
  });
}

// plugins/honcho-browser/src/filter-pickers.tsx
import { jsx as jsx11 } from "react/jsx-runtime";
var FILTERS_OPEN = "honcho-browser:filters-open";
function DirectionPicker({ direction, about, made, pick }) {
  return /* @__PURE__ */ jsx11(Picker, {
    label: "Direction",
    value: direction === "made" ? "made" : "about",
    choices: [
      { value: "about", label: about },
      { value: "made", label: made }
    ],
    pick: (picked) => {
      pick(picked === "made" ? picked : "");
    }
  });
}
function ScopeFilter({
  scope,
  scopes,
  pick
}) {
  return /* @__PURE__ */ jsx11(FilterPicker, {
    label: "Scope",
    value: scope,
    allLabel: "All scopes",
    choices: scopes.map((name) => ({ value: name, label: name })),
    pick
  });
}

// plugins/honcho-browser/src/conclusion-filters.tsx
import { jsx as jsx12, jsxs as jsxs8 } from "react/jsx-runtime";
var LEVELS = ["explicit", "deductive", "inductive", "contradiction"];
function panelFiltered(view) {
  return Boolean(view.direction ?? view.level ?? view.session ?? view.from ?? view.to);
}
function ConclusionFilters({
  view,
  peer = "",
  sessions,
  change
}) {
  const set = (name, value) => {
    change({ ...view, [name]: value || undefined }, "replace");
  };
  return /* @__PURE__ */ jsxs8(FilterBar, {
    label: "Conclusion filters",
    searchLabel: "Search conclusions",
    placeholder: "Conclusion contains…",
    q: view.q,
    search: (q) => {
      set("q", q);
    },
    active: panelFiltered(view),
    panelKey: FILTERS_OPEN,
    children: [
      /* @__PURE__ */ jsx12(DirectionPicker, {
        direction: view.direction,
        about: `About ${peer}`,
        made: `Made by ${peer}`,
        pick: (direction) => {
          set("direction", direction);
        }
      }),
      /* @__PURE__ */ jsx12(FilterPicker, {
        label: "Level",
        value: view.level,
        allLabel: "All levels",
        choices: LEVELS.map((level) => ({ value: level, label: level })),
        pick: (level) => {
          set("level", level ?? "");
        }
      }),
      /* @__PURE__ */ jsx12(FilterPicker, {
        label: "Session",
        value: view.session,
        allLabel: "All sessions",
        choices: sessions,
        pick: (session) => {
          set("session", session ?? "");
        }
      }),
      /* @__PURE__ */ jsx12(DateRange, {
        from: view.from,
        to: view.to,
        set
      })
    ]
  });
}

// plugins/honcho-browser/src/row-list.tsx
import { Button as Button3, EmptyState as EmptyState2, Skeleton as Skeleton2 } from "@hermes/plugin-sdk";
import { jsx as jsx13, jsxs as jsxs9, Fragment } from "react/jsx-runtime";
var PLACEHOLDER_ROWS = 8;
function Placeholders() {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => /* @__PURE__ */ jsxs9("li", {
    "aria-hidden": "true",
    className: "honcho-browser-row",
    children: [
      /* @__PURE__ */ jsx13(Skeleton2, {
        className: "honcho-browser-skeleton-title"
      }),
      /* @__PURE__ */ jsx13(Skeleton2, {
        className: "honcho-browser-skeleton-meta"
      })
    ]
  }, index));
}
function RowList({ label, list, filtered, empty, children }) {
  return /* @__PURE__ */ jsxs9(Fragment, {
    children: [
      list.error === undefined ? undefined : /* @__PURE__ */ jsx13("p", {
        role: "alert",
        className: "honcho-browser-status",
        children: list.error
      }),
      /* @__PURE__ */ jsx13("ul", {
        "aria-label": label,
        "aria-busy": list.loading || list.items === undefined,
        className: "honcho-browser-rows",
        children: list.items === undefined ? /* @__PURE__ */ jsx13(Placeholders, {}) : children
      }),
      list.items?.length === 0 ? /* @__PURE__ */ jsx13(EmptyState2, {
        title: filtered ? empty.filtered : empty.unfiltered
      }) : undefined,
      list.loadMore === undefined ? undefined : /* @__PURE__ */ jsx13(Button3, {
        variant: "ghost",
        size: "sm",
        className: "honcho-browser-more",
        disabled: list.loading,
        onClick: list.loadMore,
        children: "Load more"
      })
    ]
  });
}

// plugins/honcho-browser/src/picked-rows.tsx
import { jsx as jsx14, jsxs as jsxs10 } from "react/jsx-runtime";
function PickedRows({
  label,
  kind,
  list,
  filtered,
  empty,
  selected,
  pick,
  row
}) {
  return /* @__PURE__ */ jsx14(RowList, {
    label,
    list,
    filtered,
    empty,
    children: list.items?.map((item) => {
      const { badge, peers, date, body } = row(item);
      return /* @__PURE__ */ jsx14("li", {
        children: /* @__PURE__ */ jsxs10("button", {
          type: "button",
          className: "honcho-browser-row",
          "aria-current": item.id === selected || undefined,
          ...{ [`data-${kind}`]: item.id },
          onClick: () => {
            pick(item.id);
          },
          children: [
            /* @__PURE__ */ jsxs10("span", {
              className: "honcho-browser-row-head",
              children: [
                badge,
                /* @__PURE__ */ jsx14("span", {
                  className: "honcho-browser-row-meta",
                  children: peers
                }),
                /* @__PURE__ */ jsx14("span", {
                  className: "honcho-browser-row-date",
                  children: date
                })
              ]
            }),
            body
          ]
        })
      }, item.id);
    })
  });
}

// plugins/honcho-browser/src/conclusion-rows.tsx
import { jsx as jsx15 } from "react/jsx-runtime";
function ConclusionList({ list, view, change }) {
  return /* @__PURE__ */ jsx15(PickedRows, {
    label: "Conclusions",
    kind: "conclusion",
    list,
    filtered: panelFiltered(view) || Boolean(view.q),
    empty: {
      filtered: "No conclusions match these filters",
      unfiltered: "No conclusions yet"
    },
    selected: view.conclusion,
    pick: (conclusion) => {
      change({ ...view, conclusion });
    },
    row: (conclusion) => ({
      badge: /* @__PURE__ */ jsx15("span", {
        className: "honcho-browser-badge",
        "data-level": conclusion.level,
        children: conclusion.level
      }),
      peers: `${conclusion.observer} → ${conclusion.observed}`,
      date: DATE.format(new Date(conclusion.createdAt)),
      body: /* @__PURE__ */ jsx15("span", {
        className: "honcho-browser-row-content",
        children: conclusion.content
      })
    })
  });
}

// plugins/honcho-browser/src/paths.ts
function query(params) {
  const set = Object.entries(params).flatMap(([name, value]) => value === undefined || value === "" ? [] : [[name, value]]);
  return new URLSearchParams(set).toString();
}
function dayStart(day, offset = 0) {
  if (day === undefined)
    return;
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date + offset).toISOString();
}
function dayRange(from, to) {
  return { from: dayStart(from), before: dayStart(to, 1) };
}
function searchParams(q, epoch) {
  return q === undefined || q.trim() === "" ? {} : { q, epoch };
}

// plugins/honcho-browser/src/session-choice.ts
var sessionChoice = ({ id, title, createdAt }) => ({
  value: id,
  label: title ?? DATE_TIME.format(new Date(createdAt))
});

// plugins/honcho-browser/src/split.tsx
import { jsx as jsx16, jsxs as jsxs11 } from "react/jsx-runtime";
function Split({ sidebar, detail, children }) {
  return /* @__PURE__ */ jsxs11("div", {
    className: "honcho-browser-split",
    children: [
      /* @__PURE__ */ jsx16("nav", {
        "aria-label": sidebar,
        className: "honcho-browser-sidebar",
        children: children[0]
      }),
      /* @__PURE__ */ jsx16("section", {
        "aria-label": detail,
        className: "honcho-browser-detail",
        children: children[1]
      })
    ]
  });
}

// plugins/honcho-browser/src/conclusions-page.tsx
import { jsx as jsx17, jsxs as jsxs12, Fragment as Fragment2 } from "react/jsx-runtime";
function conclusionsPath({ workspace, peer }, view, epoch) {
  const { direction, level, session, from, to, q } = view;
  const params = {
    workspace,
    peer,
    direction,
    level,
    session,
    ...dayRange(from, to),
    ...searchParams(q, epoch)
  };
  return `/conclusions?${query(params)}`;
}
function ConclusionsPage({
  backend,
  scope,
  view,
  change,
  openSession
}) {
  const { store } = backend;
  const sessionsPath = scope === undefined ? "" : `/sessions?${query({ ...scope })}`;
  const sessions = usePages(store, backend.sessions, sessionsPath, true);
  const path = scope === undefined ? "" : conclusionsPath(scope, view, store.epoch());
  const list = usePages(store, backend.conclusions, path);
  return /* @__PURE__ */ jsxs12(Split, {
    sidebar: "Conclusions sidebar",
    detail: "Conclusion",
    children: [
      /* @__PURE__ */ jsxs12(Fragment2, {
        children: [
          /* @__PURE__ */ jsx17(ConclusionFilters, {
            view,
            peer: scope?.peer,
            sessions: (sessions.items ?? []).map((session) => sessionChoice(session)),
            change
          }),
          /* @__PURE__ */ jsx17(ConclusionList, {
            list,
            view,
            change
          })
        ]
      }),
      /* @__PURE__ */ jsx17(ConclusionPane, {
        backend,
        workspace: scope?.workspace,
        conclusion: view.conclusion,
        pick: (conclusion) => {
          change({ ...view, conclusion });
        },
        openSession
      })
    ]
  });
}

// plugins/honcho-browser/src/dream-detail.tsx
import { Button as Button4, EmptyState as EmptyState3 } from "@hermes/plugin-sdk";

// plugins/honcho-browser/src/dream-filters.tsx
import { jsx as jsx18, jsxs as jsxs13 } from "react/jsx-runtime";
var TYPES = ["omni", "card_refresh"];
function typeLabel(type) {
  return type.replaceAll("_", " ");
}
function panelFiltered2(view) {
  return Boolean(view.direction ?? view.type ?? view.from ?? view.to);
}
function DreamFilters({ view, peer = "", change }) {
  const set = (name, value) => {
    change({ ...view, [name]: value || undefined }, "replace");
  };
  const types = [...new Set([...TYPES, ...view.type === undefined ? [] : [view.type]])];
  return /* @__PURE__ */ jsxs13(FilterBar, {
    label: "Dream run filters",
    searchLabel: "Search dream runs",
    placeholder: "A conclusion contains…",
    q: view.q,
    search: (q) => {
      set("q", q);
    },
    active: panelFiltered2(view),
    panelKey: FILTERS_OPEN,
    children: [
      /* @__PURE__ */ jsx18(DirectionPicker, {
        direction: view.direction,
        about: `About ${peer}`,
        made: `By ${peer}`,
        pick: (direction) => {
          set("direction", direction);
        }
      }),
      /* @__PURE__ */ jsx18(FilterPicker, {
        label: "Type",
        value: view.type,
        allLabel: "All types",
        choices: types.map((type) => ({ value: type, label: typeLabel(type) })),
        pick: (type) => {
          set("type", type ?? "");
        }
      }),
      /* @__PURE__ */ jsx18(DateRange, {
        from: view.from,
        to: view.to,
        set
      })
    ]
  });
}

// plugins/honcho-browser/src/dream-detail.tsx
import { jsx as jsx19, jsxs as jsxs14 } from "react/jsx-runtime";
var UNAVAILABLE2 = "Unavailable: Honcho no longer has it.";
function Badges({ level, status }) {
  return /* @__PURE__ */ jsxs14("span", {
    className: "honcho-browser-row-head",
    children: [
      level === undefined ? undefined : /* @__PURE__ */ jsx19("span", {
        className: "honcho-browser-badge",
        "data-level": level,
        children: level
      }),
      /* @__PURE__ */ jsx19("span", {
        className: "honcho-browser-badge",
        "data-status": status,
        children: status
      })
    ]
  });
}
function Conclusion({
  conclusion,
  links
}) {
  const { id, content, level, status, removedInRun } = conclusion;
  if (status === "current") {
    return /* @__PURE__ */ jsxs14("button", {
      type: "button",
      className: "honcho-browser-row",
      onClick: () => {
        links.openConclusion(id);
      },
      children: [
        /* @__PURE__ */ jsx19(Badges, {
          level,
          status
        }),
        /* @__PURE__ */ jsx19("span", {
          className: "honcho-browser-text",
          children: content
        })
      ]
    });
  }
  return /* @__PURE__ */ jsxs14("div", {
    className: "honcho-browser-row",
    children: [
      /* @__PURE__ */ jsx19(Badges, {
        level,
        status
      }),
      /* @__PURE__ */ jsx19("span", {
        className: "honcho-browser-text",
        children: content ?? UNAVAILABLE2
      }),
      removedInRun === undefined ? undefined : /* @__PURE__ */ jsx19(Button4, {
        variant: "link",
        size: "sm",
        className: "honcho-browser-open",
        onClick: () => {
          links.pick(removedInRun);
        },
        children: "Removed in a later run"
      })
    ]
  });
}
function Created({
  created,
  links
}) {
  return /* @__PURE__ */ jsxs14("section", {
    "aria-label": "Created",
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx19("h3", {
        className: "honcho-browser-heading",
        children: "Created"
      }),
      created.length === 0 ? /* @__PURE__ */ jsx19(EmptyState3, {
        title: "No conclusions created"
      }) : /* @__PURE__ */ jsx19("ul", {
        className: "honcho-browser-rows",
        children: created.map(({ conclusion, premises }) => /* @__PURE__ */ jsxs14("li", {
          children: [
            /* @__PURE__ */ jsx19(Conclusion, {
              conclusion,
              links
            }),
            premises.length === 0 ? undefined : /* @__PURE__ */ jsx19("ul", {
              "aria-label": "Premises",
              className: "honcho-browser-rows honcho-browser-premises",
              children: premises.map((premise) => /* @__PURE__ */ jsx19("li", {
                children: /* @__PURE__ */ jsx19(Conclusion, {
                  conclusion: premise,
                  links
                })
              }, premise.id))
            })
          ]
        }, conclusion.id))
      })
    ]
  });
}
function Removed({
  removed,
  links
}) {
  if (removed.length === 0)
    return;
  return /* @__PURE__ */ jsxs14("section", {
    "aria-label": "Removed",
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx19("h3", {
        className: "honcho-browser-heading",
        children: "Removed"
      }),
      /* @__PURE__ */ jsx19("ul", {
        className: "honcho-browser-rows",
        children: removed.map(({ id, content, level, replacedBy }) => /* @__PURE__ */ jsxs14("li", {
          className: "honcho-browser-row",
          children: [
            /* @__PURE__ */ jsx19(Badges, {
              level,
              status: "removed"
            }),
            /* @__PURE__ */ jsx19("span", {
              className: "honcho-browser-text",
              children: content
            }),
            replacedBy === undefined ? undefined : /* @__PURE__ */ jsx19(Button4, {
              variant: "link",
              size: "sm",
              className: "honcho-browser-open",
              onClick: () => {
                links.openConclusion(replacedBy);
              },
              children: "Open its replacement"
            })
          ]
        }, id))
      })
    ]
  });
}
function Header({ dream }) {
  return /* @__PURE__ */ jsxs14("header", {
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsxs14("p", {
        className: "honcho-browser-row-head",
        children: [
          /* @__PURE__ */ jsx19("span", {
            className: "honcho-browser-badge",
            children: typeLabel(dream.type ?? "dream")
          }),
          /* @__PURE__ */ jsxs14("span", {
            className: "honcho-browser-row-meta",
            children: [
              dream.observer,
              " → ",
              dream.observed
            ]
          }),
          /* @__PURE__ */ jsx19("time", {
            className: "honcho-browser-row-date",
            dateTime: dream.startedAt,
            children: DATE_TIME.format(new Date(dream.startedAt))
          })
        ]
      }),
      /* @__PURE__ */ jsxs14("p", {
        className: "honcho-browser-row-meta",
        children: [
          dream.status,
          dream.trigger === undefined ? "" : ` · ${dream.trigger.replaceAll("_", " ")}`,
          " ·",
          " ",
          dream.created,
          " created · ",
          dream.removed,
          " removed"
        ]
      })
    ]
  });
}
function DreamDetailView({ backend, workspace, dream, ...links }) {
  const path = `/dream?${new URLSearchParams({ workspace, id: dream })}`;
  const { detail, error } = useDetail(backend.store, backend.dream, path);
  if (error !== undefined || detail === undefined)
    return /* @__PURE__ */ jsx19(DetailPlaceholder, {
      error
    });
  return /* @__PURE__ */ jsxs14("div", {
    className: "honcho-browser-session",
    "aria-busy": detail.dream.id !== dream,
    children: [
      /* @__PURE__ */ jsx19(Header, {
        dream: detail.dream
      }),
      /* @__PURE__ */ jsx19(Created, {
        created: detail.created,
        links
      }),
      /* @__PURE__ */ jsx19(Removed, {
        removed: detail.removed,
        links
      })
    ]
  });
}
function DreamPane({ workspace, dream, ...rest }) {
  if (dream === undefined || workspace === undefined) {
    return /* @__PURE__ */ jsx19(EmptyState3, {
      title: "No dream run selected",
      description: "Pick a run to see its changes."
    });
  }
  return /* @__PURE__ */ jsx19(DreamDetailView, {
    workspace,
    dream,
    ...rest
  });
}

// plugins/honcho-browser/src/dream-rows.tsx
import { jsx as jsx20, jsxs as jsxs15 } from "react/jsx-runtime";
function DreamList({ list, view, change }) {
  return /* @__PURE__ */ jsx20(PickedRows, {
    label: "Dream runs",
    kind: "dream",
    list,
    filtered: panelFiltered2(view) || Boolean(view.q),
    empty: { filtered: "No dream runs match these filters", unfiltered: "No dream runs yet" },
    selected: view.dream,
    pick: (dream) => {
      change({ ...view, dream });
    },
    row: (dream) => ({
      badge: /* @__PURE__ */ jsx20("span", {
        className: "honcho-browser-badge",
        children: typeLabel(dream.type ?? "dream")
      }),
      peers: `${dream.observer} → ${dream.observed}`,
      date: DATE_TIME.format(new Date(dream.startedAt)),
      body: /* @__PURE__ */ jsxs15("span", {
        className: "honcho-browser-row-meta",
        children: [
          dream.created,
          " created · ",
          dream.removed,
          " removed",
          dream.status === "completed" ? "" : ` · ${dream.status}`
        ]
      })
    })
  });
}

// plugins/honcho-browser/src/dreams-page.tsx
import { jsx as jsx21, jsxs as jsxs16, Fragment as Fragment3 } from "react/jsx-runtime";
function dreamsPath({ workspace, peer }, view, epoch) {
  const { direction, type, from, to, q } = view;
  const params = { workspace, peer, direction, type, ...dayRange(from, to), q, epoch };
  return `/dreams?${query(params)}`;
}
function DreamsPage({
  backend,
  scope,
  view,
  change,
  openConclusion
}) {
  const path = scope === undefined ? "" : dreamsPath(scope, view, backend.store.epoch());
  const list = usePages(backend.store, backend.dreams, path);
  return /* @__PURE__ */ jsxs16(Split, {
    sidebar: "Dreams sidebar",
    detail: "Dream run",
    children: [
      /* @__PURE__ */ jsxs16(Fragment3, {
        children: [
          /* @__PURE__ */ jsx21(DreamFilters, {
            view,
            peer: scope?.peer,
            change
          }),
          /* @__PURE__ */ jsx21(DreamList, {
            list,
            view,
            change
          })
        ]
      }),
      /* @__PURE__ */ jsx21(DreamPane, {
        backend,
        workspace: scope?.workspace,
        dream: view.dream,
        pick: (dream) => {
          change({ ...view, dream });
        },
        openConclusion
      })
    ]
  });
}

// plugins/honcho-browser/src/profile-page.tsx
import { EmptyState as EmptyState4, Skeleton as Skeleton3 } from "@hermes/plugin-sdk";
import { useMemo as useMemo2 } from "react";
import { jsx as jsx22, jsxs as jsxs17 } from "react/jsx-runtime";
function Card({ facts }) {
  return /* @__PURE__ */ jsxs17("section", {
    "aria-label": "Peer card",
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx22("h2", {
        className: "honcho-browser-heading",
        children: "Peer card"
      }),
      facts.length === 0 ? /* @__PURE__ */ jsx22(EmptyState4, {
        title: "No peer card yet",
        description: "Honcho has kept no facts on this peer."
      }) : /* @__PURE__ */ jsx22("ul", {
        className: "honcho-browser-facts",
        children: facts.map((fact) => /* @__PURE__ */ jsx22("li", {
          className: "honcho-browser-text",
          children: fact
        }, fact))
      })
    ]
  });
}
function Representation({ text }) {
  return /* @__PURE__ */ jsxs17("section", {
    "aria-label": "Representation",
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx22("h2", {
        className: "honcho-browser-heading",
        children: "Representation"
      }),
      text.trim() === "" ? /* @__PURE__ */ jsx22(EmptyState4, {
        title: "No representation yet",
        description: "Honcho has drawn no conclusions about this peer."
      }) : /* @__PURE__ */ jsx22("div", {
        className: "honcho-browser-markdown",
        children: /* @__PURE__ */ jsx22(Markdown, {
          children: text
        })
      })
    ]
  });
}
function ProfilePage({ backend, scope }) {
  const path = scope === undefined ? "" : `/profile?${new URLSearchParams({ ...scope })}`;
  const loaded = useResource(backend.store, backend.profile, path);
  const current = useMemo2(() => ({ path, response: loaded }), [path, loaded]);
  const shown = useLastReady(current, loaded !== undefined);
  const { response } = shown;
  let content;
  if (response === undefined) {
    content = /* @__PURE__ */ jsxs17("div", {
      "aria-busy": "true",
      className: "honcho-browser-session",
      children: [
        /* @__PURE__ */ jsx22(Skeleton3, {
          className: "honcho-browser-skeleton-title"
        }),
        /* @__PURE__ */ jsx22(Skeleton3, {
          className: "honcho-browser-skeleton-meta"
        })
      ]
    });
  } else if ("error" in response) {
    content = /* @__PURE__ */ jsx22("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: response.error
    });
  } else {
    content = /* @__PURE__ */ jsxs17("div", {
      className: "honcho-browser-session",
      "aria-busy": shown.path !== path,
      children: [
        /* @__PURE__ */ jsx22(Card, {
          facts: response.data.card
        }),
        /* @__PURE__ */ jsx22(Representation, {
          text: response.data.representation
        })
      ]
    });
  }
  return /* @__PURE__ */ jsx22("div", {
    className: "honcho-browser-detail",
    children: content
  });
}

// plugins/honcho-browser/src/search-page.tsx
import { useSyncExternalStore as useSyncExternalStore2 } from "react";

// plugins/honcho-browser/src/search-filters.tsx
import { jsx as jsx23, jsxs as jsxs18 } from "react/jsx-runtime";
var LIMITS = ["10", "25", "50", "100"];
var DEFAULT_LIMIT = "25";
function SearchFilters({
  view,
  sessions,
  scopes,
  type,
  filter,
  submit
}) {
  const set = (name, value) => {
    filter({ ...view, [name]: value || undefined });
  };
  return /* @__PURE__ */ jsxs18(FilterBar, {
    label: "Search filters",
    searchLabel: "Search messages",
    placeholder: "Search messages, then press Enter…",
    q: view.q,
    search: type,
    submit,
    active: Boolean(view.session ?? view.scope ?? view.from ?? view.to ?? view.limit),
    panelKey: FILTERS_OPEN,
    children: [
      /* @__PURE__ */ jsx23(FilterPicker, {
        label: "Session",
        value: view.session,
        allLabel: "All sessions",
        choices: sessions,
        pick: (session) => {
          set("session", session ?? "");
        }
      }),
      /* @__PURE__ */ jsx23(ScopeFilter, {
        scope: view.scope,
        scopes,
        pick: (scope) => {
          set("scope", scope ?? "");
        }
      }),
      /* @__PURE__ */ jsx23(DateRange, {
        from: view.from,
        to: view.to,
        set
      }),
      /* @__PURE__ */ jsx23(Picker, {
        label: "Results",
        value: view.limit ?? DEFAULT_LIMIT,
        choices: LIMITS.map((limit) => ({ value: limit, label: limit })),
        pick: (limit) => {
          set("limit", limit === DEFAULT_LIMIT ? "" : limit);
        }
      })
    ]
  });
}

// plugins/honcho-browser/src/search-results.tsx
import { Button as Button5, Codicon as Codicon2, EmptyState as EmptyState5 } from "@hermes/plugin-sdk";
import { jsx as jsx24, jsxs as jsxs19 } from "react/jsx-runtime";
function escaped(word) {
  return word.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}
function Marked({
  content,
  words
}) {
  if (words.length === 0)
    return content;
  const pattern = new RegExp(words.map((word) => escaped(word)).join("|"), "giu");
  const pieces = [];
  let shown = 0;
  for (const { 0: match, index } of content.matchAll(pattern)) {
    pieces.push(content.slice(shown, index), /* @__PURE__ */ jsx24("mark", {
      children: match
    }, index));
    shown = index + match.length;
  }
  pieces.push(content.slice(shown));
  return pieces;
}
function SearchResults({ results, marked, loading, openSession }) {
  return /* @__PURE__ */ jsxs19("table", {
    "aria-label": "Search results",
    "aria-busy": loading,
    className: "honcho-browser-results",
    children: [
      /* @__PURE__ */ jsx24("thead", {
        children: /* @__PURE__ */ jsxs19("tr", {
          children: [
            /* @__PURE__ */ jsx24("th", {
              scope: "col",
              children: "Sent"
            }),
            /* @__PURE__ */ jsx24("th", {
              scope: "col",
              children: "Peer"
            }),
            /* @__PURE__ */ jsx24("th", {
              scope: "col",
              children: "Session"
            }),
            /* @__PURE__ */ jsx24("th", {
              scope: "col",
              children: "Message"
            })
          ]
        })
      }),
      /* @__PURE__ */ jsx24("tbody", {
        children: results.map((result) => {
          const open = () => {
            openSession(result.sessionId, result.id);
          };
          return /* @__PURE__ */ jsxs19("tr", {
            "data-message": result.id,
            tabIndex: 0,
            title: "Open in session",
            onClick: open,
            onKeyDown: (event) => {
              if (event.key === "Enter")
                open();
            },
            children: [
              /* @__PURE__ */ jsx24("td", {
                className: "honcho-browser-results-date",
                children: DATE_TIME.format(new Date(result.createdAt))
              }),
              /* @__PURE__ */ jsx24("td", {
                children: result.peer
              }),
              /* @__PURE__ */ jsx24("td", {
                className: "honcho-browser-results-session",
                children: result.title ?? result.sessionId
              }),
              /* @__PURE__ */ jsx24("td", {
                className: "honcho-browser-text",
                children: /* @__PURE__ */ jsx24(Marked, {
                  content: result.content,
                  words: marked
                })
              })
            ]
          }, `${result.sessionId}/${result.id}`);
        })
      })
    ]
  });
}
function SearchOutcome({ search, highlight, openSession }) {
  if (search === undefined) {
    return /* @__PURE__ */ jsx24(EmptyState5, {
      title: "Type a query and press Enter",
      description: "Each search asks Honcho once, so it runs only when you press Enter."
    });
  }
  const { sent, q } = search;
  if (sent.response === undefined)
    return /* @__PURE__ */ jsx24("p", {
      className: "honcho-browser-searching",
      children: "Searching…"
    });
  if ("error" in sent.response) {
    return /* @__PURE__ */ jsxs19("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: [
        "The search failed: ",
        sent.response.error
      ]
    });
  }
  if (sent.response.data.length === 0 && !sent.loading) {
    return /* @__PURE__ */ jsx24(EmptyState5, {
      title: `No results for “${q}”`,
      description: "Try other words or filters."
    });
  }
  return /* @__PURE__ */ jsx24(SearchResults, {
    results: sent.response.data,
    marked: highlight ? q.split(/\s+/u).filter(Boolean) : [],
    loading: sent.loading,
    openSession
  });
}
function HighlightToggle({
  on,
  set
}) {
  return /* @__PURE__ */ jsxs19(Button5, {
    variant: "ghost",
    size: "sm",
    "aria-pressed": on,
    title: "Mark the query's words in the results",
    onClick: () => {
      set(!on);
    },
    children: [
      /* @__PURE__ */ jsx24(Codicon2, {
        name: "symbol-color",
        "aria-hidden": "true"
      }),
      "Highlight"
    ]
  });
}

// plugins/honcho-browser/src/search-page.tsx
import { jsx as jsx25, jsxs as jsxs20 } from "react/jsx-runtime";
var HIGHLIGHT = "honcho-browser:search-highlight";
function searchPath({ workspace, peer }, view, q) {
  const { session, scope, from, to, limit = DEFAULT_LIMIT } = view;
  const params = { workspace, peer, q, session, scope, ...dayRange(from, to), limit };
  return `/search?${query(params)}`;
}
function lastSearch(backend, { workspace, peer }) {
  const sent = backend.search.last();
  if (sent === undefined)
    return;
  const params = new URLSearchParams(sent.path.slice(sent.path.indexOf("?") + 1));
  if (params.get("workspace") !== workspace || params.get("peer") !== peer)
    return;
  return { sent, q: params.get("q") ?? "" };
}
function searchState(backend, scope, view) {
  const search = scope === undefined ? undefined : lastSearch(backend, scope);
  return {
    search,
    filtersChanged: scope !== undefined && search !== undefined && searchPath(scope, view, search.q) !== search.sent.path,
    submit: () => {
      const q = view.q?.trim() ?? "";
      if (scope !== undefined && q)
        backend.search.submit(searchPath(scope, view, q));
    }
  };
}
function SearchPage({
  backend,
  scope,
  view,
  change,
  openSession
}) {
  const { store } = backend;
  useSyncExternalStore2(store.subscribe, store.version);
  const [highlight, setHighlight] = useStoredFlag(HIGHLIGHT);
  const sessions = usePages(store, backend.sessions, scope === undefined ? "" : `/sessions?${query({ ...scope })}`, true);
  const scopes = useResource(store, backend.scopes, scope === undefined ? "" : `/scopes?${query({ workspace: scope.workspace })}`);
  const { search, filtersChanged, submit } = searchState(backend, scope, view);
  return /* @__PURE__ */ jsxs20("div", {
    className: "honcho-browser-search-page",
    children: [
      /* @__PURE__ */ jsxs20("div", {
        className: "honcho-browser-search-bar",
        children: [
          /* @__PURE__ */ jsx25(SearchFilters, {
            view,
            sessions: (sessions.items ?? []).map((session) => sessionChoice(session)),
            scopes: dataOf(scopes) ?? [],
            type: (q) => {
              change({ ...view, q: q || undefined }, "replace");
            },
            filter: (next) => {
              change(next, "replace");
            },
            submit
          }),
          /* @__PURE__ */ jsx25(HighlightToggle, {
            on: highlight,
            set: setHighlight
          })
        ]
      }),
      filtersChanged && /* @__PURE__ */ jsx25("p", {
        role: "status",
        className: "honcho-browser-status",
        children: "Filters changed: press Enter to search again."
      }),
      /* @__PURE__ */ jsx25(SearchOutcome, {
        search,
        highlight,
        openSession
      })
    ]
  });
}

// plugins/honcho-browser/src/sessions-page.tsx
import { EmptyState as EmptyState7 } from "@hermes/plugin-sdk";

// plugins/honcho-browser/src/session-detail.tsx
import { Button as Button6, EmptyState as EmptyState6, Skeleton as Skeleton4 } from "@hermes/plugin-sdk";
import { useEffect as useEffect3, useRef } from "react";
import { jsx as jsx26, jsxs as jsxs21, Fragment as Fragment4 } from "react/jsx-runtime";
var PLACEHOLDER_MESSAGES = 4;
function Placeholders2() {
  return Array.from({ length: PLACEHOLDER_MESSAGES }, (_, index) => /* @__PURE__ */ jsxs21("div", {
    "aria-hidden": "true",
    className: "honcho-browser-message",
    children: [
      /* @__PURE__ */ jsx26(Skeleton4, {
        className: "honcho-browser-skeleton-meta"
      }),
      /* @__PURE__ */ jsx26(Skeleton4, {
        className: "honcho-browser-skeleton-title"
      })
    ]
  }, index));
}
function Summaries({ detail }) {
  const shown = [
    ["Short summary", detail.short],
    ["Long summary", detail.long]
  ].flatMap(([label, summary]) => summary === undefined ? [] : [{ label, summary }]);
  if (shown.length === 0) {
    return /* @__PURE__ */ jsx26(EmptyState6, {
      title: "No summary yet",
      description: "Honcho has not summarised it."
    });
  }
  return shown.map(({ label, summary }) => /* @__PURE__ */ jsxs21("section", {
    "aria-label": label,
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx26("h3", {
        className: "honcho-browser-heading",
        children: label
      }),
      /* @__PURE__ */ jsx26("p", {
        className: "honcho-browser-text",
        children: summary
      })
    ]
  }, label));
}
function Members({ members }) {
  return /* @__PURE__ */ jsxs21("section", {
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx26("h3", {
        className: "honcho-browser-heading",
        children: "Members"
      }),
      /* @__PURE__ */ jsx26("ul", {
        "aria-label": "Members",
        className: "honcho-browser-members",
        children: members.map((member) => /* @__PURE__ */ jsx26("li", {
          children: member
        }, member))
      })
    ]
  });
}
function Message({ message, highlighted }) {
  const shown = useRef(null);
  useEffect3(() => {
    if (highlighted)
      shown.current?.scrollIntoView({ block: "center" });
  }, [highlighted]);
  return /* @__PURE__ */ jsxs21("article", {
    ref: shown,
    "data-message": message.id,
    "aria-current": highlighted || undefined,
    className: "honcho-browser-message",
    children: [
      /* @__PURE__ */ jsxs21("header", {
        className: "honcho-browser-row-meta",
        children: [
          /* @__PURE__ */ jsx26("span", {
            className: "honcho-browser-row-title",
            children: message.peer
          }),
          " ",
          /* @__PURE__ */ jsx26("time", {
            dateTime: message.createdAt,
            children: DATE_TIME.format(new Date(message.createdAt))
          })
        ]
      }),
      /* @__PURE__ */ jsx26("p", {
        className: "honcho-browser-text",
        children: message.content
      })
    ]
  });
}
function useSeek(list, message) {
  const missing = message !== undefined && list.current && list.items !== undefined && !list.items.some(({ id }) => id === message);
  const { loadMore, loading } = list;
  useEffect3(() => {
    if (missing && !loading)
      loadMore?.();
  }, [missing, loading, loadMore]);
}
function Messages({
  list,
  message
}) {
  return /* @__PURE__ */ jsxs21("section", {
    "aria-label": "Messages",
    "aria-busy": list.loading,
    className: "honcho-browser-messages",
    children: [
      /* @__PURE__ */ jsx26("h3", {
        className: "honcho-browser-heading",
        children: "Messages"
      }),
      list.items?.length === 0 ? /* @__PURE__ */ jsx26(EmptyState6, {
        title: "No messages"
      }) : undefined,
      list.items === undefined ? /* @__PURE__ */ jsx26(Placeholders2, {}) : list.items.map((row) => /* @__PURE__ */ jsx26(Message, {
        message: row,
        highlighted: row.id === message
      }, row.id)),
      list.loadMore === undefined ? undefined : /* @__PURE__ */ jsx26(Button6, {
        variant: "ghost",
        size: "sm",
        className: "honcho-browser-more",
        disabled: list.loading,
        onClick: list.loadMore,
        children: "Load more"
      })
    ]
  });
}
function SessionDetailView({
  backend,
  workspace,
  session,
  message
}) {
  const base = `/session?${new URLSearchParams({ workspace, id: session })}`;
  const list = usePages(backend.store, backend.session, base);
  useSeek(list, message);
  const detail = list.first?.detail;
  if (list.error !== undefined) {
    return /* @__PURE__ */ jsx26("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: list.error
    });
  }
  return /* @__PURE__ */ jsxs21("div", {
    className: "honcho-browser-session",
    "aria-busy": !list.current,
    children: [
      detail === undefined ? undefined : /* @__PURE__ */ jsxs21(Fragment4, {
        children: [
          /* @__PURE__ */ jsx26("h2", {
            className: "honcho-browser-title",
            children: DATE_TIME.format(new Date(detail.createdAt))
          }),
          /* @__PURE__ */ jsx26("p", {
            className: "honcho-browser-row-meta",
            children: detail.id
          }),
          /* @__PURE__ */ jsx26(Summaries, {
            detail
          }),
          /* @__PURE__ */ jsx26(Members, {
            members: detail.members
          })
        ]
      }),
      /* @__PURE__ */ jsx26(Messages, {
        list,
        message
      })
    ]
  });
}

// plugins/honcho-browser/src/session-filters.tsx
import { jsx as jsx27, jsxs as jsxs22 } from "react/jsx-runtime";
function SessionFilters({ view, scopes, change }) {
  const set = (name, value) => {
    change({ ...view, [name]: value || undefined }, "replace");
  };
  return /* @__PURE__ */ jsxs22(FilterBar, {
    label: "Session filters",
    searchLabel: "Search sessions",
    placeholder: "Title or summary contains…",
    q: view.q,
    search: (q) => {
      set("q", q);
    },
    active: Boolean(view.scope ?? view.from ?? view.to),
    panelKey: FILTERS_OPEN,
    children: [
      /* @__PURE__ */ jsx27(ScopeFilter, {
        scope: view.scope,
        scopes,
        pick: (scope) => {
          set("scope", scope ?? "");
        }
      }),
      /* @__PURE__ */ jsx27(DateRange, {
        from: view.from,
        to: view.to,
        set
      })
    ]
  });
}

// plugins/honcho-browser/src/session-rows.tsx
import { useEffect as useEffect4, useSyncExternalStore as useSyncExternalStore3 } from "react";
import { jsx as jsx28, jsxs as jsxs23 } from "react/jsx-runtime";
var SUMMARY_BATCH = 50;
function summaryPaths(workspace, sessions) {
  const paths = [];
  for (let start = 0;start < sessions.length; start += SUMMARY_BATCH) {
    const batch = sessions.slice(start, start + SUMMARY_BATCH);
    const query = new URLSearchParams([
      ["workspace", workspace],
      ...batch.map(({ id }) => ["id", id])
    ]);
    paths.push(`/summaries?${query.toString()}`);
  }
  return paths;
}
function useSummaries(backend, workspace, sessions) {
  const { store, summaries } = backend;
  useSyncExternalStore3(store.subscribe, store.version);
  const paths = summaryPaths(workspace, sessions);
  const generation = store.generation();
  const wanted = paths.join(`
`);
  useEffect4(() => {
    for (const path of wanted.split(`
`))
      if (path)
        summaries.request(path, generation);
  }, [summaries, wanted, generation]);
  const found = new Map;
  for (const path of paths) {
    for (const [id, summary] of dataOf(summaries.read(path)?.response) ?? [])
      found.set(id, summary);
  }
  return found;
}
function Row({ session, summary, selected, pick }) {
  const start = DATE_TIME.format(new Date(session.createdAt));
  return /* @__PURE__ */ jsx28("li", {
    children: /* @__PURE__ */ jsxs23("button", {
      type: "button",
      className: "honcho-browser-row",
      "aria-current": selected || undefined,
      "data-session": session.id,
      onClick: () => {
        pick(session.id);
      },
      children: [
        /* @__PURE__ */ jsxs23("span", {
          className: "honcho-browser-row-head",
          children: [
            /* @__PURE__ */ jsx28("span", {
              className: "honcho-browser-row-title",
              children: session.title ?? start
            }),
            session.title === undefined ? undefined : /* @__PURE__ */ jsx28("span", {
              className: "honcho-browser-row-date",
              children: start
            })
          ]
        }),
        summary === undefined ? undefined : /* @__PURE__ */ jsx28("span", {
          className: "honcho-browser-row-summary",
          children: summary
        })
      ]
    })
  });
}
function SessionRows({
  backend,
  workspace,
  sessions,
  selected,
  pick
}) {
  const summaries = useSummaries(backend, workspace ?? "", workspace === undefined ? [] : sessions);
  return sessions.map((session) => /* @__PURE__ */ jsx28(Row, {
    session,
    summary: summaries.get(session.id),
    selected: session.id === selected,
    pick
  }, session.id));
}
function SessionList({
  backend,
  workspace,
  list,
  view,
  change
}) {
  return /* @__PURE__ */ jsx28(RowList, {
    label: "Sessions",
    list,
    filtered: Boolean(view.scope ?? view.from ?? view.to ?? view.q),
    empty: { filtered: "No sessions match these filters", unfiltered: "No sessions yet" },
    children: list.items === undefined ? undefined : /* @__PURE__ */ jsx28(SessionRows, {
      backend,
      workspace,
      sessions: list.items,
      selected: view.session,
      pick: (session) => {
        change({ ...view, session, message: undefined });
      }
    })
  });
}

// plugins/honcho-browser/src/sessions-page.tsx
import { jsx as jsx29, jsxs as jsxs24, Fragment as Fragment5 } from "react/jsx-runtime";
function sessionsPath({ workspace, peer }, view, epoch) {
  const { scope, from, to, q } = view;
  const params = { workspace, peer, scope, ...dayRange(from, to), ...searchParams(q, epoch) };
  return `/sessions?${query(params)}`;
}
function SessionsPage({ backend, scope, view, change }) {
  const workspace = scope?.workspace;
  const scopes = useResource(backend.store, backend.scopes, workspace === undefined ? "" : `/scopes?${query({ workspace })}`);
  const path = scope === undefined ? "" : sessionsPath(scope, view, backend.store.epoch());
  const list = usePages(backend.store, backend.sessions, path);
  return /* @__PURE__ */ jsxs24(Split, {
    sidebar: "Sessions sidebar",
    detail: "Session",
    children: [
      /* @__PURE__ */ jsxs24(Fragment5, {
        children: [
          /* @__PURE__ */ jsx29(SessionFilters, {
            view,
            scopes: scopes !== undefined && "data" in scopes ? scopes.data : [],
            change
          }),
          /* @__PURE__ */ jsx29(SessionList, {
            backend,
            workspace,
            list,
            view,
            change
          })
        ]
      }),
      view.session === undefined || workspace === undefined ? /* @__PURE__ */ jsx29(EmptyState7, {
        title: "No session selected",
        description: "Pick a session to read it."
      }) : /* @__PURE__ */ jsx29(SessionDetailView, {
        backend,
        workspace,
        session: view.session,
        message: view.message
      })
    ]
  });
}

// plugins/honcho-browser/src/tab-body.tsx
import { jsx as jsx30 } from "react/jsx-runtime";
var pinned = ({ bar }) => ({
  workspace: bar.workspace,
  peer: bar.peer
});
function DreamsTab({ backend, state, location, go }) {
  return /* @__PURE__ */ jsx30(DreamsPage, {
    backend,
    scope: state.scope,
    view: location.dreams,
    change: (dreams, mode) => {
      go({ ...location, ...pinned(state), dreams }, mode);
    },
    openConclusion: (conclusion) => {
      go({
        ...location,
        ...pinned(state),
        tab: "conclusions",
        conclusions: { conclusion }
      });
    }
  });
}
function SearchTab({
  backend,
  state,
  location,
  go,
  openSession
}) {
  return /* @__PURE__ */ jsx30(SearchPage, {
    backend,
    scope: state.scope,
    view: location.search,
    change: (search, mode) => {
      go({ ...location, ...pinned(state), search }, mode);
    },
    openSession
  });
}
function TabBody({ backend, state, location, go }) {
  if (state.error !== undefined) {
    return /* @__PURE__ */ jsx30("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: state.error
    });
  }
  const { scope } = state;
  const { workspace, peer } = pinned(state);
  const openSession = (session, message) => {
    go({ ...location, workspace, peer, tab: "sessions", sessions: { session, message } });
  };
  if (location.tab === "profile") {
    return /* @__PURE__ */ jsx30(ProfilePage, {
      backend,
      scope
    });
  }
  if (location.tab === "sessions") {
    return /* @__PURE__ */ jsx30(SessionsPage, {
      backend,
      scope,
      view: location.sessions,
      change: (sessions, mode) => {
        go({ ...location, workspace, peer, sessions }, mode);
      }
    });
  }
  if (location.tab === "conclusions") {
    return /* @__PURE__ */ jsx30(ConclusionsPage, {
      backend,
      scope,
      view: location.conclusions,
      change: (conclusions, mode) => {
        go({ ...location, workspace, peer, conclusions }, mode);
      },
      openSession
    });
  }
  if (location.tab === "dreams") {
    return /* @__PURE__ */ jsx30(DreamsTab, {
      backend,
      state,
      location,
      go
    });
  }
  return /* @__PURE__ */ jsx30(SearchTab, {
    backend,
    state,
    location,
    go,
    openSession
  });
}

// plugins/honcho-browser/src/memory-page.tsx
import { jsx as jsx31, jsxs as jsxs25 } from "react/jsx-runtime";
function MemoryPage({ rest }) {
  const backend = backendFor(rest);
  const [location, go] = useMemoryLocation();
  const state = useScope(backend, location, go);
  return /* @__PURE__ */ jsxs25("section", {
    "aria-label": "Memory",
    className: "honcho-browser",
    "data-page-surface": "",
    children: [
      /* @__PURE__ */ jsxs25("header", {
        className: "honcho-browser-header",
        children: [
          /* @__PURE__ */ jsx31(PageTabs, {
            value: location.tab,
            onChange: (tab) => {
              go({ ...location, tab });
            }
          }),
          /* @__PURE__ */ jsxs25("div", {
            className: "honcho-browser-actions",
            children: [
              /* @__PURE__ */ jsx31(ScopeBar, {
                ...state.bar
              }),
              /* @__PURE__ */ jsx31(RefreshButton, {
                refresh: backend.store.refresh
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx31("section", {
        role: "tabpanel",
        "aria-label": TAB_LABELS[location.tab],
        className: "honcho-browser-body",
        children: /* @__PURE__ */ jsx31(TabBody, {
          backend,
          state,
          location,
          go
        })
      })
    ]
  });
}

// plugins/honcho-browser/src/styles.ts
var memoryStyles = `
${uiStyles(".honcho-browser")}
.honcho-browser{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem)}
.honcho-browser-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;padding:0 1rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
.honcho-browser-header .portal-page-tabs{border-bottom:0}
.honcho-browser-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.5rem}
.honcho-browser-scope{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}
.honcho-browser-body{flex:1;min-height:0;overflow:auto}
.honcho-browser-split{display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0}
.honcho-browser-sidebar{display:flex;flex-direction:column;gap:.5rem;min-height:0;overflow:auto;padding:.75rem .5rem;border-right:1px solid var(--ui-stroke-secondary)}
.honcho-browser-detail{min-width:0;overflow:auto;padding:1rem 1.5rem}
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
.honcho-browser-members{display:flex;flex-wrap:wrap;gap:.5rem;margin:0;padding:0;list-style:none}
.honcho-browser-messages{display:flex;flex-direction:column;gap:.25rem}
.honcho-browser-message{display:flex;flex-direction:column;gap:.25rem;padding:.5rem .625rem;border-radius:var(--portal-radius-control,.375rem)}
.honcho-browser-message[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background))}
.honcho-browser-open{align-self:flex-start}
.honcho-browser-premises{margin-left:1rem;padding-left:.5rem;border-left:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
.honcho-browser-search-page{display:flex;flex-direction:column;gap:.75rem;padding:.75rem 1rem}
.honcho-browser-search-bar{display:flex;align-items:flex-start;gap:.5rem}
.honcho-browser .honcho-browser-search-bar>.ui-filter-bar{flex:1;max-width:48rem;padding:0}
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
`;

// plugins/honcho-browser/src/plugin.tsx
import { jsx as jsx32 } from "react/jsx-runtime";
var plugin = {
  id: "honcho-browser",
  name: "Memory",
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement("style");
    style.textContent = memoryStyles;
    document.head.append(style);
    ctx.onDispose(() => {
      style.remove();
    });
    ctx.registerMany([
      {
        id: "page",
        area: ROUTES_AREA,
        data: { path: MEMORY_PATH },
        render: () => /* @__PURE__ */ jsx32(MemoryPage, {
          rest: ctx.rest
        })
      },
      {
        id: "nav",
        area: SIDEBAR_NAV_AREA,
        data: { path: MEMORY_PATH, label: "Memory", codicon: "database" }
      }
    ]);
  }
};
var plugin_default = plugin;
export {
  plugin_default as default
};
