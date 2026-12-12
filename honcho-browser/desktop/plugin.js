// honcho-browser/src/plugin.tsx
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

// honcho-browser/src/location.ts
import { host } from "@hermes/plugin-sdk";
import { useEffect, useState } from "react";
var MEMORY_PATH = "/memory";
var TABS = ["profile", "sessions", "conclusions", "dreams", "search"];
var SESSIONS_VIEW = ["scope", "from", "to", "q", "session", "message"];
var SAVED_VIEW = "honcho-browser:view";
function parse(query) {
  const params = new URLSearchParams(query);
  return {
    workspace: params.get("workspace") ?? undefined,
    peer: params.get("peer") ?? undefined,
    tab: TABS.find((tab) => tab === params.get("tab")) ?? "sessions",
    sessions: Object.fromEntries(SESSIONS_VIEW.flatMap((name) => {
      const value = params.get(name);
      return value === null || value === "" ? [] : [[name, value]];
    }))
  };
}
function viewQuery(location) {
  const params = new URLSearchParams;
  if (location.workspace !== undefined)
    params.set("workspace", location.workspace);
  if (location.peer !== undefined)
    params.set("peer", location.peer);
  params.set("tab", location.tab);
  for (const name of SESSIONS_VIEW) {
    const value = location.sessions[name];
    if (value !== undefined && value !== "")
      params.set(name, value);
  }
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

// honcho-browser/src/memory-page.tsx
import { Button as Button4, Codicon as Codicon2, EmptyState as EmptyState3 } from "@hermes/plugin-sdk";

// honcho-browser/src/api.ts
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

// honcho-browser/src/backend.ts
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
function resource(store, rest, parse) {
  const settled = new Map;
  const pending = new Map;
  const load = async (path, generation) => {
    let response;
    try {
      response = { data: parse(await rest(path)) };
    } catch (error) {
      response = { error: errorMessage(error) };
    }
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
    session: resource(store, rest, parseSessionPage)
  };
}

// honcho-browser/src/page-tabs.tsx
import { jsx } from "react/jsx-runtime";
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
function PageTabs({ value, onChange }) {
  const onKeyDown = (event) => {
    const step = STEPS[event.key];
    if (step === undefined)
      return;
    event.preventDefault();
    const target = step(TABS.indexOf(value));
    for (const next of TABS.slice(target, target + 1)) {
      onChange(next);
      event.currentTarget.querySelector(`[data-tab-id="${next}"]`)?.focus();
    }
  };
  return /* @__PURE__ */ jsx("div", {
    className: "portal-page-tabs",
    "data-variant": "underline",
    children: /* @__PURE__ */ jsx("div", {
      role: "tablist",
      "aria-label": "Memory pages",
      className: "portal-page-tabs-list",
      onKeyDown,
      children: TABS.map((tab) => /* @__PURE__ */ jsx("button", {
        type: "button",
        role: "tab",
        "aria-selected": tab === value,
        tabIndex: tab === value ? 0 : -1,
        "data-tab-id": tab,
        onClick: () => {
          onChange(tab);
        },
        children: /* @__PURE__ */ jsx("span", {
          className: "portal-page-tab-content",
          children: /* @__PURE__ */ jsx("span", {
            className: "portal-page-tab-label",
            children: TAB_LABELS[tab]
          })
        })
      }, tab))
    })
  });
}

// honcho-browser/src/scope-bar.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hermes/plugin-sdk";
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
function Picker({ label, value, choices, pick }) {
  return /* @__PURE__ */ jsxs("div", {
    role: "group",
    "aria-label": label,
    className: "honcho-browser-picker",
    children: [
      /* @__PURE__ */ jsx2("span", {
        "aria-hidden": "true",
        className: "honcho-browser-picker-label",
        children: label
      }),
      /* @__PURE__ */ jsxs(Select, {
        value: value ?? "",
        onValueChange: pick,
        disabled: choices.length === 0,
        children: [
          /* @__PURE__ */ jsx2(SelectTrigger, {
            "aria-label": label,
            className: "honcho-browser-picker-trigger",
            children: /* @__PURE__ */ jsx2(SelectValue, {
              placeholder: "…"
            })
          }),
          /* @__PURE__ */ jsx2(SelectContent, {
            children: choices.map((choice) => /* @__PURE__ */ jsx2(SelectItem, {
              value: choice.value,
              children: choice.label
            }, choice.value))
          })
        ]
      })
    ]
  });
}
function ScopeBar(props) {
  return /* @__PURE__ */ jsxs("div", {
    className: "honcho-browser-scope",
    children: [
      /* @__PURE__ */ jsx2(Picker, {
        label: "Workspace",
        value: props.workspace,
        choices: props.workspaces,
        pick: props.pickWorkspace
      }),
      /* @__PURE__ */ jsx2(Picker, {
        label: "Peer",
        value: props.peer,
        choices: props.peers,
        pick: props.pickPeer
      })
    ]
  });
}

// honcho-browser/src/request.ts
import { useEffect as useEffect2, useState as useState2, useSyncExternalStore } from "react";
function useRequest(store, resource, wanted) {
  useSyncExternalStore(store.subscribe, store.version);
  const generation = store.generation();
  useEffect2(() => {
    if (wanted !== undefined)
      resource.request(wanted, generation);
  }, [resource, wanted, generation]);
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
function pagePath(base, cursor) {
  return cursor === undefined ? base : `${base}&${new URLSearchParams({ cursor })}`;
}
var NOTHING = {
  first: undefined,
  items: [],
  error: undefined,
  wanted: undefined,
  nextCursor: undefined,
  started: false
};
function walk(resource, base, count) {
  if (!base)
    return NOTHING;
  let first;
  const items = [];
  let wanted;
  let cursor;
  for (let index = 0;index < count; index += 1) {
    const path = pagePath(base, cursor);
    const cached = resource.read(path);
    if (cached === undefined || !cached.fresh)
      wanted ??= path;
    if (cached === undefined)
      return { first, items, error: undefined, wanted, nextCursor: cursor, started: index > 0 };
    if ("error" in cached.response) {
      const { error } = cached.response;
      return { first, items, error, wanted, nextCursor: undefined, started: true };
    }
    first ??= cached.response.data;
    items.push(...cached.response.data.items);
    cursor = cached.response.data.nextCursor;
    if (cursor === undefined)
      break;
  }
  return { first, items, error: undefined, wanted, nextCursor: cursor, started: true };
}
function usePageCount(base, all) {
  const [counts, setCounts] = useState2({ base, count: 1 });
  const count = counts.base === base ? counts.count : 1;
  const more = () => {
    setCounts({ base, count: count + 1 });
  };
  return [all ? Infinity : count, more];
}
function useShownBase(base, started) {
  const [shown, setShown] = useState2(base);
  if (started && shown !== base)
    setShown(base);
  return started ? base : shown;
}
function usePages(store, resource, base, all = false) {
  const [count, more] = usePageCount(base, all);
  const current = walk(resource, base, count);
  const shownBase = useShownBase(base, current.started);
  const shown = shownBase === base ? current : walk(resource, shownBase, 1);
  useRequest(store, resource, current.wanted);
  return {
    first: shown.first,
    items: shown.started ? shown.items : undefined,
    error: shown.error,
    current: current.started,
    loading: current.wanted !== undefined,
    loadMore: current.nextCursor === undefined || all ? undefined : more
  };
}

// honcho-browser/src/scope.ts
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
    workspace,
    peer,
    error: errorOf(listing) ?? peerList.error,
    bar: {
      workspace,
      workspaces: workspaces.map((w) => ({ value: w.key, label: w.label })),
      pickWorkspace: (key) => {
        go({ ...location, workspace: key, peer: undefined, sessions: {} });
      },
      peer,
      peers: peerChoices(peers, peer),
      pickPeer: (id) => {
        go({
          ...location,
          workspace,
          peer: id,
          sessions: { ...location.sessions, session: undefined }
        });
      }
    }
  };
}

// honcho-browser/src/sessions-page.tsx
import { Button as Button3, EmptyState as EmptyState2 } from "@hermes/plugin-sdk";

// honcho-browser/src/session-detail.tsx
import { Button, EmptyState, Skeleton } from "@hermes/plugin-sdk";
import { useEffect as useEffect3, useRef } from "react";
import { jsx as jsx3, jsxs as jsxs2, Fragment } from "react/jsx-runtime";
var PLACEHOLDER_MESSAGES = 4;
var SENT = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
function Placeholders() {
  return Array.from({ length: PLACEHOLDER_MESSAGES }, (_, index) => /* @__PURE__ */ jsxs2("div", {
    "aria-hidden": "true",
    className: "honcho-browser-message",
    children: [
      /* @__PURE__ */ jsx3(Skeleton, {
        className: "honcho-browser-skeleton-meta"
      }),
      /* @__PURE__ */ jsx3(Skeleton, {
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
    return /* @__PURE__ */ jsx3(EmptyState, {
      title: "No summary yet",
      description: "Honcho has not summarised it."
    });
  }
  return shown.map(({ label, summary }) => /* @__PURE__ */ jsxs2("section", {
    "aria-label": label,
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx3("h3", {
        className: "honcho-browser-heading",
        children: label
      }),
      /* @__PURE__ */ jsx3("p", {
        className: "honcho-browser-text",
        children: summary
      })
    ]
  }, label));
}
function Members({ members }) {
  return /* @__PURE__ */ jsxs2("section", {
    className: "honcho-browser-block",
    children: [
      /* @__PURE__ */ jsx3("h3", {
        className: "honcho-browser-heading",
        children: "Members"
      }),
      /* @__PURE__ */ jsx3("ul", {
        "aria-label": "Members",
        className: "honcho-browser-members",
        children: members.map((member) => /* @__PURE__ */ jsx3("li", {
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
  return /* @__PURE__ */ jsxs2("article", {
    ref: shown,
    "data-message": message.id,
    "aria-current": highlighted || undefined,
    className: "honcho-browser-message",
    children: [
      /* @__PURE__ */ jsxs2("header", {
        className: "honcho-browser-row-meta",
        children: [
          /* @__PURE__ */ jsx3("span", {
            className: "honcho-browser-row-title",
            children: message.peer
          }),
          " ",
          /* @__PURE__ */ jsx3("time", {
            dateTime: message.createdAt,
            children: SENT.format(new Date(message.createdAt))
          })
        ]
      }),
      /* @__PURE__ */ jsx3("p", {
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
  return /* @__PURE__ */ jsxs2("section", {
    "aria-label": "Messages",
    "aria-busy": list.loading,
    className: "honcho-browser-messages",
    children: [
      /* @__PURE__ */ jsx3("h3", {
        className: "honcho-browser-heading",
        children: "Messages"
      }),
      list.items?.length === 0 ? /* @__PURE__ */ jsx3(EmptyState, {
        title: "No messages"
      }) : undefined,
      list.items === undefined ? /* @__PURE__ */ jsx3(Placeholders, {}) : list.items.map((row) => /* @__PURE__ */ jsx3(Message, {
        message: row,
        highlighted: row.id === message
      }, row.id)),
      list.loadMore === undefined ? undefined : /* @__PURE__ */ jsx3(Button, {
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
    return /* @__PURE__ */ jsx3("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: list.error
    });
  }
  return /* @__PURE__ */ jsxs2("div", {
    className: "honcho-browser-session",
    "aria-busy": !list.current,
    children: [
      detail === undefined ? undefined : /* @__PURE__ */ jsxs2(Fragment, {
        children: [
          /* @__PURE__ */ jsx3("h2", {
            className: "honcho-browser-title",
            children: SENT.format(new Date(detail.createdAt))
          }),
          /* @__PURE__ */ jsx3("p", {
            className: "honcho-browser-row-meta",
            children: detail.id
          }),
          /* @__PURE__ */ jsx3(Summaries, {
            detail
          }),
          /* @__PURE__ */ jsx3(Members, {
            members: detail.members
          })
        ]
      }),
      /* @__PURE__ */ jsx3(Messages, {
        list,
        message
      })
    ]
  });
}

// honcho-browser/src/session-filters.tsx
import { Button as Button2, Codicon, Input } from "@hermes/plugin-sdk";
import { useId } from "react";

// honcho-browser/src/stored-flag.ts
import { useState as useState3 } from "react";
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
  const [value, setValue] = useState3(() => stored(key));
  const set = (next) => {
    setValue(next);
    store(key, next);
  };
  return [value, set];
}

// honcho-browser/src/session-filters.tsx
import { jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var ALL_SCOPES = "*";
var PANEL_OPEN = "honcho-browser:filters-open";
function FilterPanel({ id, open, view, scopes, set }) {
  return /* @__PURE__ */ jsxs3("div", {
    id,
    hidden: !open,
    className: "honcho-browser-filter-panel",
    children: [
      /* @__PURE__ */ jsx4(Picker, {
        label: "Scope",
        value: view.scope ?? ALL_SCOPES,
        choices: [
          { value: ALL_SCOPES, label: "All scopes" },
          ...scopes.map((scope) => ({ value: scope, label: scope }))
        ],
        pick: (scope) => {
          set("scope", scope === ALL_SCOPES ? "" : scope);
        }
      }),
      /* @__PURE__ */ jsxs3("div", {
        className: "honcho-browser-dates",
        children: [
          /* @__PURE__ */ jsx4(Input, {
            type: "date",
            "aria-label": "From",
            value: view.from ?? "",
            max: view.to,
            onChange: (event) => {
              set("from", event.currentTarget.value);
            }
          }),
          /* @__PURE__ */ jsx4(Input, {
            type: "date",
            "aria-label": "To",
            value: view.to ?? "",
            min: view.from,
            onChange: (event) => {
              set("to", event.currentTarget.value);
            }
          })
        ]
      })
    ]
  });
}
function SessionFilters(props) {
  const { view, change } = props;
  const panelId = useId();
  const [open, setOpen] = useStoredFlag(PANEL_OPEN);
  const set = (name, value) => {
    change({ ...view, [name]: value || undefined }, "replace");
  };
  const hiddenFilters = !open && Boolean(view.scope ?? view.from ?? view.to);
  return /* @__PURE__ */ jsxs3("div", {
    role: "search",
    "aria-label": "Session filters",
    className: "honcho-browser-filters",
    children: [
      /* @__PURE__ */ jsxs3("div", {
        className: "honcho-browser-search",
        children: [
          /* @__PURE__ */ jsx4(Input, {
            type: "search",
            "aria-label": "Search sessions",
            placeholder: "Title or summary contains…",
            value: view.q ?? "",
            onChange: (event) => {
              set("q", event.currentTarget.value);
            }
          }),
          /* @__PURE__ */ jsxs3(Button2, {
            variant: "ghost",
            size: "sm",
            "aria-label": hiddenFilters ? "Filters (some set)" : "Filters",
            title: "Filters",
            "aria-expanded": open,
            "aria-controls": panelId,
            className: "honcho-browser-filter-toggle",
            onClick: () => {
              setOpen(!open);
            },
            children: [
              /* @__PURE__ */ jsx4(Codicon, {
                name: "filter",
                "aria-hidden": "true"
              }),
              hiddenFilters ? /* @__PURE__ */ jsx4("span", {
                "aria-hidden": "true",
                className: "honcho-browser-filter-dot"
              }) : undefined
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx4(FilterPanel, {
        ...props,
        id: panelId,
        open,
        set
      })
    ]
  });
}

// honcho-browser/src/session-rows.tsx
import { Skeleton as Skeleton2 } from "@hermes/plugin-sdk";
import { useEffect as useEffect4, useSyncExternalStore as useSyncExternalStore2 } from "react";
import { jsx as jsx5, jsxs as jsxs4 } from "react/jsx-runtime";
var PLACEHOLDER_ROWS = 8;
var SUMMARY_BATCH = 50;
var START = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
function Placeholders2() {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => /* @__PURE__ */ jsxs4("li", {
    "aria-hidden": "true",
    className: "honcho-browser-row",
    children: [
      /* @__PURE__ */ jsx5(Skeleton2, {
        className: "honcho-browser-skeleton-title"
      }),
      /* @__PURE__ */ jsx5(Skeleton2, {
        className: "honcho-browser-skeleton-meta"
      })
    ]
  }, index));
}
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
  useSyncExternalStore2(store.subscribe, store.version);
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
  const start = START.format(new Date(session.createdAt));
  return /* @__PURE__ */ jsx5("li", {
    children: /* @__PURE__ */ jsxs4("button", {
      type: "button",
      className: "honcho-browser-row",
      "aria-current": selected || undefined,
      "data-session": session.id,
      onClick: () => {
        pick(session.id);
      },
      children: [
        /* @__PURE__ */ jsxs4("span", {
          className: "honcho-browser-row-head",
          children: [
            /* @__PURE__ */ jsx5("span", {
              className: "honcho-browser-row-title",
              children: session.title ?? start
            }),
            session.title === undefined ? undefined : /* @__PURE__ */ jsx5("span", {
              className: "honcho-browser-row-date",
              children: start
            })
          ]
        }),
        summary === undefined ? undefined : /* @__PURE__ */ jsx5("span", {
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
  const listed = workspace === undefined ? [] : sessions ?? [];
  const summaries = useSummaries(backend, workspace ?? "", listed);
  if (sessions === undefined)
    return /* @__PURE__ */ jsx5(Placeholders2, {});
  return sessions.map((session) => /* @__PURE__ */ jsx5(Row, {
    session,
    summary: summaries.get(session.id),
    selected: session.id === selected,
    pick
  }, session.id));
}

// honcho-browser/src/sessions-page.tsx
import { jsx as jsx6, jsxs as jsxs5, Fragment as Fragment2 } from "react/jsx-runtime";
function query(params) {
  const set = Object.entries(params).flatMap(([name, value]) => value === undefined || value === "" ? [] : [[name, value]]);
  return new URLSearchParams(set).toString();
}
function filtered(view) {
  return Boolean(view.scope ?? view.from ?? view.to ?? view.q);
}
function SessionList({ backend, workspace, list, view, change }) {
  return /* @__PURE__ */ jsxs5(Fragment2, {
    children: [
      list.error === undefined ? undefined : /* @__PURE__ */ jsx6("p", {
        role: "alert",
        className: "honcho-browser-status",
        children: list.error
      }),
      /* @__PURE__ */ jsx6("ul", {
        "aria-label": "Sessions",
        "aria-busy": list.loading || list.items === undefined,
        className: "honcho-browser-rows",
        children: /* @__PURE__ */ jsx6(SessionRows, {
          backend,
          workspace,
          sessions: list.items,
          selected: view.session,
          pick: (session) => {
            change({ ...view, session, message: undefined });
          }
        })
      }),
      list.items?.length === 0 ? /* @__PURE__ */ jsx6(EmptyState2, {
        title: filtered(view) ? "No sessions match these filters" : "No sessions yet"
      }) : undefined,
      list.loadMore === undefined ? undefined : /* @__PURE__ */ jsx6(Button3, {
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
function dayStart(day, offset = 0) {
  if (day === undefined)
    return;
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date + offset).toISOString();
}
function sessionsPath(workspace, peer, view, epoch) {
  if (workspace === undefined || peer === undefined)
    return "";
  const { scope, from, to, q } = view;
  const range = { from: dayStart(from), before: dayStart(to, 1) };
  const search = (q ?? "").trim() === "" ? {} : { q, epoch };
  return `/sessions?${query({ workspace, peer, scope, ...range, ...search })}`;
}
function SessionsPage({
  backend,
  workspace,
  peer,
  view,
  change
}) {
  const scopes = useResource(backend.store, backend.scopes, workspace === undefined ? "" : `/scopes?${query({ workspace })}`);
  const path = sessionsPath(workspace, peer, view, backend.store.epoch());
  const list = usePages(backend.store, backend.sessions, path);
  return /* @__PURE__ */ jsxs5("div", {
    className: "honcho-browser-split",
    children: [
      /* @__PURE__ */ jsxs5("nav", {
        "aria-label": "Sessions sidebar",
        className: "honcho-browser-sidebar",
        children: [
          /* @__PURE__ */ jsx6(SessionFilters, {
            view,
            scopes: scopes !== undefined && "data" in scopes ? scopes.data : [],
            change
          }),
          /* @__PURE__ */ jsx6(SessionList, {
            backend,
            workspace,
            list,
            view,
            change
          })
        ]
      }),
      /* @__PURE__ */ jsx6("section", {
        "aria-label": "Session",
        className: "honcho-browser-detail",
        children: view.session === undefined || workspace === undefined ? /* @__PURE__ */ jsx6(EmptyState2, {
          title: "No session selected",
          description: "Pick a session to read it."
        }) : /* @__PURE__ */ jsx6(SessionDetailView, {
          backend,
          workspace,
          session: view.session,
          message: view.message
        })
      })
    ]
  });
}

// honcho-browser/src/memory-page.tsx
import { jsx as jsx7, jsxs as jsxs6 } from "react/jsx-runtime";
function TabBody({ backend, scope, location, go }) {
  if (scope.error !== undefined) {
    return /* @__PURE__ */ jsx7("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: scope.error
    });
  }
  if (location.tab === "sessions") {
    return /* @__PURE__ */ jsx7(SessionsPage, {
      backend,
      workspace: scope.workspace,
      peer: scope.peer,
      view: location.sessions,
      change: (sessions, mode) => {
        go({ ...location, workspace: scope.workspace, peer: scope.peer, sessions }, mode);
      }
    });
  }
  return /* @__PURE__ */ jsx7(EmptyState3, {
    title: "Coming soon",
    description: `${TAB_LABELS[location.tab]} is not built yet.`
  });
}
function MemoryPage({ rest }) {
  const backend = backendFor(rest);
  const [location, go] = useMemoryLocation();
  const scope = useScope(backend, location, go);
  return /* @__PURE__ */ jsxs6("section", {
    "aria-label": "Memory",
    className: "honcho-browser",
    "data-page-surface": "",
    children: [
      /* @__PURE__ */ jsxs6("header", {
        className: "honcho-browser-header",
        children: [
          /* @__PURE__ */ jsx7(PageTabs, {
            value: location.tab,
            onChange: (tab) => {
              go({ ...location, tab });
            }
          }),
          /* @__PURE__ */ jsxs6("div", {
            className: "honcho-browser-actions",
            children: [
              /* @__PURE__ */ jsx7(ScopeBar, {
                ...scope.bar
              }),
              /* @__PURE__ */ jsx7(Button4, {
                variant: "ghost",
                size: "sm",
                "aria-label": "Refresh",
                title: "Refresh",
                onClick: backend.store.refresh,
                children: /* @__PURE__ */ jsx7(Codicon2, {
                  name: "refresh",
                  "aria-hidden": "true"
                })
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx7("section", {
        role: "tabpanel",
        "aria-label": TAB_LABELS[location.tab],
        className: "honcho-browser-body",
        children: /* @__PURE__ */ jsx7(TabBody, {
          backend,
          scope,
          location,
          go
        })
      })
    ]
  });
}

// honcho-browser/src/styles.ts
var memoryStyles = `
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
.honcho-browser-skeleton-title{height:.875rem;width:70%;margin-block:.0625rem}
.honcho-browser-skeleton-meta{height:.625rem;width:55%;margin-block:.0625rem}
.honcho-browser-more{align-self:center;margin:.25rem 0}
.honcho-browser-session{display:flex;flex-direction:column;gap:1.25rem;max-width:56rem}
.honcho-browser-session[aria-busy=true]{opacity:.6;transition:opacity var(--portal-motion-base,.2s)}
.honcho-browser-title{margin:0;font-size:1.125rem;font-weight:var(--portal-weight-medium,500)}
.honcho-browser-block{display:flex;flex-direction:column;gap:.375rem}
.honcho-browser-heading{margin:0;color:var(--portal-text-secondary,var(--ui-text-secondary));font-size:var(--portal-type-meta-size,.75rem);font-weight:var(--portal-weight-medium,500);text-transform:uppercase;letter-spacing:.04em}
.honcho-browser-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.honcho-browser-members{display:flex;flex-wrap:wrap;gap:.5rem;margin:0;padding:0;list-style:none}
.honcho-browser-messages{display:flex;flex-direction:column;gap:.25rem}
.honcho-browser-message{display:flex;flex-direction:column;gap:.25rem;padding:.5rem .625rem;border-radius:var(--portal-radius-control,.375rem)}
.honcho-browser-message[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background))}
.honcho-browser-status{margin:0;padding:1rem 0;color:var(--portal-text-danger,var(--ui-red))}
:where(.honcho-browser) :where(.portal-page-tabs){display:flex;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))}
:where(.honcho-browser) :where(.portal-page-tabs-list){display:flex;gap:1.5rem}
:where(.honcho-browser) :where(.portal-page-tabs-list>[role=tab]){height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer}
:where(.honcho-browser) :where(.portal-page-tabs-list>[aria-selected=true]){border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:500}
:where(.honcho-browser) :where(.portal-page-tab-content){display:inline-flex;gap:.375rem}
:where(.honcho-browser) :where(.portal-page-tab-label){white-space:nowrap}
`;

// honcho-browser/src/plugin.tsx
import { jsx as jsx8 } from "react/jsx-runtime";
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
        render: () => /* @__PURE__ */ jsx8(MemoryPage, {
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
