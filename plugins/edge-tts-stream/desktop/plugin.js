// plugins/edge-tts-stream/src/plugin.tsx
import { Button as Button4, host } from "@hermes/plugin-sdk";
import { useEffect as useEffect2, useMemo, useState as useState3 } from "react";

// plugins/edge-tts-stream/src/api.ts
function field(value, key) {
  if (value !== null && typeof value === "object") {
    const result = Reflect.get(value, key);
    if (typeof result === "string")
      return result;
  }
  throw new TypeError("Invalid speech field " + key);
}
function state(value) {
  if (value === null || typeof value !== "object" || !("settings" in value) || !("locked" in value) || !Array.isArray(value.locked))
    throw new TypeError("Invalid settings");
  const s = value.settings;
  return {
    settings: {
      voice: field(s, "voice"),
      rate: field(s, "rate"),
      pitch: field(s, "pitch"),
      volume: field(s, "volume"),
      output_format: field(s, "output_format")
    },
    locked: value.locked.map(String)
  };
}
function voice(item) {
  return { id: field(item, "id"), language: field(item, "language"), gender: field(item, "gender") };
}
function api(rest, profile) {
  const query = "?profile=" + encodeURIComponent(profile);
  return {
    read: async () => state(await rest("/settings" + query)),
    save: async (body) => state(await rest("/settings" + query, { method: "PUT", body })),
    voices: async () => {
      const data = await rest("/voices" + query);
      if (!Array.isArray(data))
        throw new TypeError("Invalid catalog");
      return data.map((item) => voice(item)).toSorted((a, b) => a.id.localeCompare(b.id));
    },
    preview: async (settings, text) => {
      const data = await rest("/preview" + query, { method: "POST", body: { settings, text } });
      const mp3 = field(data, "mp3");
      if (!mp3)
        throw new TypeError("No audio");
      return "data:audio/mpeg;base64," + mp3;
    }
  };
}

// plugins/edge-tts-stream/src/controls.tsx
import { useEffect, useState } from "react";
import { jsx, jsxs, Fragment } from "react/jsx-runtime";
var names = new Intl.DisplayNames(undefined, { type: "language" });
function locale(id) {
  const [language, region] = id.split("-");
  return language + "-" + region;
}
function label(id) {
  try {
    return names.of(id) ?? id;
  } catch {
    return id;
  }
}
function catalog(voices, language, filter) {
  const languages = [...new Set(voices.map((v) => v.language))].toSorted((a, b) => label(a).localeCompare(label(b)));
  const matches = voices.filter((v) => (!language || language === v.language) && (v.id + " " + v.gender + " " + label(v.language)).toLowerCase().includes(filter.trim().toLowerCase()));
  return { languages, matches };
}
function VoicePicker({ speech, change, voices }) {
  const [filter, setFilter] = useState("");
  const [language, setLanguage] = useState(locale(speech.voice));
  const { languages, matches } = catalog(voices, language, filter);
  return /* @__PURE__ */ jsxs(Fragment, {
    children: [
      /* @__PURE__ */ jsxs("div", {
        className: "edge-pair",
        children: [
          /* @__PURE__ */ jsxs("label", {
            children: [
              "Language",
              /* @__PURE__ */ jsxs("select", {
                value: language,
                onChange: (e) => {
                  setLanguage(e.target.value);
                  setFilter("");
                },
                children: [
                  /* @__PURE__ */ jsx("option", {
                    value: "",
                    children: "All languages"
                  }),
                  languages.map((id) => /* @__PURE__ */ jsx("option", {
                    value: id,
                    children: label(id)
                  }, id))
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsxs("label", {
            children: [
              "Search voices",
              /* @__PURE__ */ jsx("input", {
                type: "search",
                placeholder: "Name or locale",
                value: filter,
                onChange: (e) => {
                  setFilter(e.target.value);
                }
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsxs("label", {
        children: [
          "Voice",
          /* @__PURE__ */ jsxs("select", {
            value: speech.voice,
            onChange: (e) => {
              change("voice", e.target.value);
            },
            children: [
              !matches.some((v) => v.id === speech.voice) && /* @__PURE__ */ jsxs("option", {
                value: speech.voice,
                children: [
                  speech.voice,
                  " (selected)"
                ]
              }),
              matches.map((v) => /* @__PURE__ */ jsxs("option", {
                value: v.id,
                children: [
                  v.id,
                  " · ",
                  v.gender
                ]
              }, v.id))
            ]
          })
        ]
      }),
      matches.length === 0 && /* @__PURE__ */ jsx("small", {
        children: "No matching voices. Try another language or search."
      })
    ]
  });
}
function Voices(props) {
  const [voices, setVoices] = useState();
  const fixed = props.locked.includes("voice");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await props.client.voices();
        if (active)
          setVoices(data);
      } catch {
        if (active)
          setVoices([]);
      }
    }
    if (!fixed)
      load();
    return () => {
      active = false;
    };
  }, [props.client, fixed]);
  if (fixed)
    return /* @__PURE__ */ jsxs("label", {
      children: [
        "Voice · Managed",
        /* @__PURE__ */ jsx("input", {
          value: props.speech.voice,
          disabled: true
        })
      ]
    });
  if (!voices)
    return /* @__PURE__ */ jsx("p", {
      children: "Loading voices…"
    });
  if (voices.length === 0)
    return /* @__PURE__ */ jsxs("label", {
      children: [
        "Voice ID",
        /* @__PURE__ */ jsx("input", {
          value: props.speech.voice,
          onChange: (e) => {
            props.change("voice", e.target.value);
          }
        }),
        /* @__PURE__ */ jsx("small", {
          children: "Voice catalog unavailable. Enter an Edge voice ID."
        })
      ]
    });
  return /* @__PURE__ */ jsx(VoicePicker, {
    ...props,
    voices
  });
}
var sliders = [
  { key: "rate", name: "Speed", min: -50, max: 100, unit: "%" },
  { key: "pitch", name: "Pitch", min: -50, max: 50, unit: "Hz" },
  { key: "volume", name: "Volume", min: -100, max: 100, unit: "%" }
];
function Adjustments({ speech, change, locked }) {
  return /* @__PURE__ */ jsxs(Fragment, {
    children: [
      sliders.map(({ key, name, min, max, unit }) => /* @__PURE__ */ jsxs("label", {
        children: [
          /* @__PURE__ */ jsxs("span", {
            children: [
              name,
              locked.includes(key) && " · Managed",
              /* @__PURE__ */ jsx("output", {
                children: speech[key]
              })
            ]
          }),
          /* @__PURE__ */ jsx("input", {
            type: "range",
            "aria-label": name,
            "aria-valuetext": speech[key],
            min,
            max,
            disabled: locked.includes(key),
            value: Number(speech[key].replace(unit, "")),
            onChange: (e) => {
              change(key, (e.target.valueAsNumber >= 0 ? "+" : "") + e.target.value + unit);
            }
          })
        ]
      }, key)),
      /* @__PURE__ */ jsxs("label", {
        children: [
          "File format",
          locked.includes("output_format") && " · Managed",
          /* @__PURE__ */ jsxs("select", {
            value: speech.output_format,
            disabled: locked.includes("output_format"),
            onChange: (e) => {
              change("output_format", e.target.value);
            },
            children: [
              /* @__PURE__ */ jsx("option", {
                value: "auto",
                children: "Auto"
              }),
              /* @__PURE__ */ jsx("option", {
                value: "mp3",
                children: "MP3"
              }),
              /* @__PURE__ */ jsx("option", {
                value: "ogg",
                children: "Ogg / Opus"
              }),
              /* @__PURE__ */ jsx("option", {
                value: "wav",
                children: "WAV"
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx("small", {
        children: "Auto uses MP3 for files and Ogg/Opus for Discord and other voice messages. Live playback always uses PCM."
      })
    ]
  });
}
// packages/ui/src/date-range.tsx
import { Input } from "@hermes/plugin-sdk";
import { useId } from "react";
// packages/ui/src/filter-bar.tsx
import { useId as useId3 } from "react";

// packages/ui/src/icon-button.tsx
import { Button, Codicon } from "@hermes/plugin-sdk";

// packages/ui/src/search-input.tsx
import { Input as Input2 } from "@hermes/plugin-sdk";
import { useId as useId2 } from "react";

// packages/ui/src/stored-flag.ts
import { useState as useState2 } from "react";
// packages/ui/src/markdown.tsx
import { Streamdown } from "@hermes/plugin-sdk";
import { createContext, useContext } from "react";
var noResolver = () => {
  return;
};
var ResolverContext = createContext(noResolver);
// packages/ui/src/page-tabs.tsx
import { useLayoutEffect, useRef } from "react";
// packages/ui/src/picker.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hermes/plugin-sdk";
// packages/ui/src/row-list.tsx
import { Button as Button2, EmptyState } from "@hermes/plugin-sdk";

// packages/ui/src/states.tsx
import { Skeleton } from "@hermes/plugin-sdk";
// packages/ui/src/sidebar-layout.tsx
import { Button as Button3, Codicon as Codicon2 } from "@hermes/plugin-sdk";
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
// plugins/edge-tts-stream/src/styles.ts
var styles = `
.edge-settings{max-width:40rem;display:grid;gap:1rem;padding:1rem 0 2rem;font-size:${theme.bodySize};color:${theme.primaryText}}
.edge-settings :is(fieldset,section,label){display:grid;gap:.55rem;min-width:0}
.edge-settings :is(fieldset,section){border:0;border-block-start:${theme.divider};margin:0;padding:1.25rem 0 0;gap:1rem}
.edge-settings :is(select,input:not([type=range])){border:${theme.divider};border-radius:${theme.controlRadius};color:inherit;background:var(--ui-bg-elevated,Canvas);padding:.55rem .7rem;min-width:0;width:100%;font:inherit}
.edge-settings :disabled{opacity:.65;cursor:not-allowed}
.edge-settings input[type=range]{width:100%;accent-color:${theme.brandText}}
.edge-settings output{float:right;font-variant-numeric:tabular-nums;color:${theme.brandText}}
.edge-settings small{color:${theme.secondaryText};line-height:1.5;font-size:${theme.metaSize}}
.edge-settings .edge-actions{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
.edge-settings audio{height:2.25rem;max-width:100%}
.edge-settings .edge-pair{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(min(14rem,100%),1fr))}
.edge-settings [role=alert]{color:${theme.dangerText}}
`;

// plugins/edge-tts-stream/src/plugin.tsx
import { jsx as jsx2, jsxs as jsxs2, Fragment as Fragment2 } from "react/jsx-runtime";
function Preview({ client, speech }) {
  const [text, setText] = useState3("Hello, this is how I sound with these settings.");
  const [audio, setAudio] = useState3("");
  const [busy, setBusy] = useState3(false);
  const [failed, setFailed] = useState3(false);
  async function preview() {
    setBusy(true);
    setFailed(false);
    setAudio("");
    try {
      setAudio(await client.preview(speech, text.trim()));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ jsxs2("section", {
    children: [
      /* @__PURE__ */ jsxs2("label", {
        children: [
          "Preview text",
          /* @__PURE__ */ jsx2("input", {
            maxLength: 250,
            value: text,
            onChange: (e) => {
              setText(e.target.value);
            }
          })
        ]
      }),
      /* @__PURE__ */ jsxs2("div", {
        className: "edge-actions",
        children: [
          /* @__PURE__ */ jsx2(Button4, {
            variant: "outline",
            disabled: busy || !text.trim(),
            onClick: () => {
              preview();
            },
            children: busy ? "Generating…" : "Preview voice"
          }),
          audio && /* @__PURE__ */ jsx2("audio", {
            "aria-label": "Voice preview",
            autoPlay: true,
            controls: true,
            src: audio
          })
        ]
      }),
      failed && /* @__PURE__ */ jsx2("p", {
        role: "alert",
        children: "Preview failed. Check the voice ID and connection."
      }),
      /* @__PURE__ */ jsx2("small", {
        children: "Preview sends this sample to Microsoft Edge without saving your settings."
      })
    ]
  });
}
function Editor({ client, initial }) {
  const [speech, setSpeech] = useState3(initial.settings);
  const [saved, setSaved] = useState3(initial);
  const [busy, setBusy] = useState3(false);
  const [status, setStatus] = useState3("");
  function change(key, value) {
    setSpeech((previous) => ({ ...previous, [key]: value }));
    setStatus("");
  }
  async function save() {
    setBusy(true);
    try {
      const result = await client.save(speech);
      setSpeech(result.settings);
      setSaved(result);
      setStatus("Settings saved.");
    } catch {
      setStatus("Could not save settings. Check the values or reload this page.");
    } finally {
      setBusy(false);
    }
  }
  const { locked } = saved;
  const dirty = JSON.stringify(saved.settings) !== JSON.stringify(speech);
  return /* @__PURE__ */ jsxs2(Fragment2, {
    children: [
      locked.length > 0 && /* @__PURE__ */ jsx2("small", {
        children: "Managed settings are read-only for this profile."
      }),
      /* @__PURE__ */ jsxs2("fieldset", {
        disabled: busy,
        children: [
          /* @__PURE__ */ jsx2(Voices, {
            client,
            speech,
            change,
            locked
          }),
          /* @__PURE__ */ jsx2(Adjustments, {
            speech,
            change,
            locked
          })
        ]
      }),
      /* @__PURE__ */ jsx2(Preview, {
        client,
        speech
      }),
      /* @__PURE__ */ jsxs2("div", {
        className: "edge-actions",
        children: [
          /* @__PURE__ */ jsx2(Button4, {
            disabled: !dirty || busy || !speech.voice.trim(),
            onClick: () => {
              save();
            },
            children: busy ? "Saving…" : "Save settings"
          }),
          /* @__PURE__ */ jsx2(Button4, {
            variant: "ghost",
            disabled: !dirty || busy,
            onClick: () => {
              setSpeech(saved.settings);
              setStatus("");
            },
            children: "Discard"
          }),
          /* @__PURE__ */ jsx2("span", {
            role: "status",
            children: status
          })
        ]
      })
    ]
  });
}
function Profile({ rest, profile }) {
  const client = useMemo(() => api(rest, profile), [rest, profile]);
  const [data, setData] = useState3();
  const [failed, setFailed] = useState3(false);
  useEffect2(() => {
    let active = true;
    async function load() {
      try {
        const value = await client.read();
        if (active)
          setData(value);
      } catch {
        if (active)
          setFailed(true);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [client]);
  if (failed)
    return /* @__PURE__ */ jsx2("p", {
      role: "alert",
      children: "Could not load settings. Check that Edge TTS Stream is enabled for this profile."
    });
  return data ? /* @__PURE__ */ jsx2(Editor, {
    client,
    initial: data
  }) : /* @__PURE__ */ jsx2("p", {
    children: "Loading settings…"
  });
}
function profileNames(value) {
  if (value === null || typeof value !== "object" || !("profiles" in value) || !Array.isArray(value.profiles))
    return [];
  return value.profiles.flatMap((p) => p !== null && typeof p === "object" && ("name" in p) && typeof p.name === "string" ? [p.name] : []);
}
function Page({ rest }) {
  const [profiles, setProfiles] = useState3();
  const [selection, setSelection] = useState3("");
  useEffect2(() => {
    async function load() {
      try {
        setProfiles(profileNames(await host.profiles.list()));
      } catch {
        setProfiles([]);
      }
    }
    load();
  }, []);
  if (!profiles)
    return /* @__PURE__ */ jsx2("p", {
      children: "Loading profiles…"
    });
  const profile = selection || profiles[0];
  if (profile === undefined)
    return /* @__PURE__ */ jsx2("p", {
      role: "alert",
      children: "Could not load Hermes profiles."
    });
  return /* @__PURE__ */ jsxs2("div", {
    className: "edge-settings",
    children: [
      /* @__PURE__ */ jsx2("style", {
        children: styles
      }),
      /* @__PURE__ */ jsxs2("label", {
        children: [
          "Agent profile",
          /* @__PURE__ */ jsx2("select", {
            value: profile,
            onChange: (e) => {
              setSelection(e.target.value);
            },
            children: profiles.map((name) => /* @__PURE__ */ jsx2("option", {
              children: name
            }, name))
          })
        ]
      }),
      /* @__PURE__ */ jsx2(Profile, {
        rest,
        profile
      }, profile)
    ]
  });
}
var plugin = {
  id: "edge-tts-stream",
  name: "Edge TTS Stream",
  defaultEnabled: true,
  register(ctx) {
    ctx.registerSettingsPage?.({
      id: "speech",
      title: "Edge TTS Stream",
      icon: "unmute",
      render: () => /* @__PURE__ */ jsx2(Page, {
        rest: ctx.rest
      })
    });
  }
};
var plugin_default = plugin;
export {
  plugin_default as default
};
