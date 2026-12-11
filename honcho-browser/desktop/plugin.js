// honcho-browser/src/plugin.tsx
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

// honcho-browser/src/location.ts
import { host } from "@hermes/plugin-sdk";
import { useEffect, useState } from "react";
var MEMORY_PATH = "/memory";
var TABS = ["profile", "sessions", "conclusions", "dreams", "search"];
function read() {
  const { hash } = window.location;
  const query = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  const params = new URLSearchParams(query);
  return {
    workspace: params.get("workspace") ?? undefined,
    peer: params.get("peer") ?? undefined,
    tab: TABS.find((tab) => tab === params.get("tab")) ?? "sessions"
  };
}
function href(location) {
  const params = new URLSearchParams;
  if (location.workspace !== undefined)
    params.set("workspace", location.workspace);
  if (location.peer !== undefined)
    params.set("peer", location.peer);
  params.set("tab", location.tab);
  return `${MEMORY_PATH}?${params.toString()}`;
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
  const go = (next) => {
    setLocation(next);
    host.navigate(href(next));
  };
  return [location, go];
}

// honcho-browser/src/memory-page.tsx
import { EmptyState } from "@hermes/plugin-sdk";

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
function parsePeers(data) {
  const peers = list(data, "peers").map((peer) => {
    const id = field(peer, "id");
    if (typeof id !== "string")
      throw new TypeError("The backend sent a malformed peer.");
    return id;
  });
  return { peers, nextCursor: optionalText(field(data, "nextCursor")) };
}

// honcho-browser/src/request.ts
import { useEffect as useEffect2, useState as useState2 } from "react";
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
async function load(rest, path, parse) {
  try {
    return { data: parse(await rest(path)) };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
function dataOf(response) {
  return response !== undefined && "data" in response ? response.data : undefined;
}
function errorOf(...responses) {
  for (const response of responses) {
    if (response !== undefined && "error" in response)
      return response.error;
  }
  return;
}
function useBackend(rest, path, parse) {
  const [settled, setSettled] = useState2();
  useEffect2(() => {
    if (!path)
      return;
    const superseded = new AbortController;
    (async () => {
      const response = await load(rest, path, parse);
      if (!superseded.signal.aborted)
        setSettled({ path, response });
    })();
    return () => {
      superseded.abort();
    };
  }, [rest, path, parse]);
  return settled?.path === path ? settled.response : undefined;
}

// honcho-browser/src/scope.ts
function peersPath(workspace) {
  return workspace === undefined ? "" : `/peers?${new URLSearchParams({ workspace: workspace.key })}`;
}
function peerChoices(peers, peer) {
  const shown = peers ?? (peer === undefined ? [] : [peer]);
  return shown.map((id) => ({ value: id, label: id }));
}
function useScope(rest, location, go) {
  const listing = useBackend(rest, "/workspaces", parseWorkspaces);
  const workspaces = dataOf(listing) ?? [];
  const workspace = workspaces.find((w) => w.key === location.workspace) ?? workspaces[0];
  const peerPage = useBackend(rest, peersPath(workspace), parsePeers);
  const peers = dataOf(peerPage)?.peers;
  const peer = location.peer ?? workspace?.defaultPeer ?? peers?.[0];
  return {
    error: errorOf(listing, peerPage),
    bar: {
      workspace: workspace?.key,
      workspaces: workspaces.map((w) => ({ value: w.key, label: w.label })),
      pickWorkspace: (key) => {
        go({ ...location, workspace: key, peer: undefined });
      },
      peer,
      peers: peerChoices(peers, peer),
      pickPeer: (id) => {
        go({ ...location, workspace: workspace?.key, peer: id });
      }
    }
  };
}

// honcho-browser/src/memory-page.tsx
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
function TabBody({
  tab,
  error
}) {
  if (error !== undefined) {
    return /* @__PURE__ */ jsx3("p", {
      role: "alert",
      className: "honcho-browser-status",
      children: error
    });
  }
  if (tab === "sessions")
    return;
  return /* @__PURE__ */ jsx3(EmptyState, {
    title: "Coming soon",
    description: `${TAB_LABELS[tab]} is not built yet.`
  });
}
function MemoryPage({ rest }) {
  const [location, go] = useMemoryLocation();
  const scope = useScope(rest, location, go);
  return /* @__PURE__ */ jsx3("section", {
    "aria-label": "Memory",
    className: "honcho-browser",
    "data-page-surface": "",
    children: /* @__PURE__ */ jsxs2("div", {
      className: "honcho-browser-stage page-stage",
      children: [
        /* @__PURE__ */ jsxs2("header", {
          className: "portal-page-header",
          "data-tabs": "",
          children: [
            /* @__PURE__ */ jsx3("div", {
              className: "portal-page-header-block",
              children: /* @__PURE__ */ jsxs2("div", {
                className: "portal-page-header-title",
                children: [
                  /* @__PURE__ */ jsx3("h1", {
                    children: "Memory"
                  }),
                  /* @__PURE__ */ jsx3("div", {
                    className: "portal-page-header-description",
                    children: "What Honcho remembers for your Hermes profiles, read-only."
                  }),
                  /* @__PURE__ */ jsx3("div", {
                    className: "portal-page-header-actions",
                    children: /* @__PURE__ */ jsx3(ScopeBar, {
                      ...scope.bar
                    })
                  })
                ]
              })
            }),
            /* @__PURE__ */ jsx3(PageTabs, {
              value: location.tab,
              onChange: (tab) => {
                go({ ...location, tab });
              }
            })
          ]
        }),
        /* @__PURE__ */ jsx3("section", {
          role: "tabpanel",
          "aria-label": TAB_LABELS[location.tab],
          className: "honcho-browser-body",
          children: /* @__PURE__ */ jsx3(TabBody, {
            tab: location.tab,
            error: scope.error
          })
        })
      ]
    })
  });
}

// honcho-browser/src/styles.ts
var memoryStyles = `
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
`;

// honcho-browser/src/plugin.tsx
import { jsx as jsx4 } from "react/jsx-runtime";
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
        render: () => /* @__PURE__ */ jsx4(MemoryPage, {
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
