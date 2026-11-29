import { JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { npmName } from "../shared/packages";
import type {
  InstalledPackage,
  MarketPackage,
  PackageOpStatus,
  PackageType,
} from "../shared/rpc-schema";
import { supportedExtension } from "../shared/supported-extensions";
import { ContentPage } from "./ContentPage";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import {
  ArrowUpCircle,
  Check,
  CircleAlert,
  Copy,
  Download,
  ExternalLink,
  Package,
  Puzzle,
  Search,
  Trash2,
} from "./lucide";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { Button } from "./primitives/Button";
import { SearchField } from "./primitives/SearchField";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { rpc } from "./rpc";
import { receivePackageOp, showError, useStore } from "./store";
import { useTooltip } from "./Tooltip";
import "./extensions.css";
function CopyCommand(_props: { source: string }) {
  const translationDictionary = useTranslationDictionary();
  const [copiedSource, setCopiedSource] = createSignal<string>();
  const copied = createMemo(() => copiedSource() === _props.source);
  let componentMounted = true,
    copyRequestRevision = 0;
  const timer = {
    current: undefined,
  } as {
    current: ReturnType<typeof setTimeout> | undefined;
  };
  createEffect(
    () => [],
    () => {
      return () => {
        componentMounted = false;
        copyRequestRevision++;
        clearTimeout(timer.current);
      };
    },
  );
  async function copy() {
    const source = _props.source,
      requestRevision = ++copyRequestRevision;
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error(translationDictionary()["Clipboard is unavailable."]);
      await navigator.clipboard.writeText(`pi install ${source}`);
      if (
        !componentMounted ||
        requestRevision !== copyRequestRevision ||
        _props.source !== source
      )
        return;
      setCopiedSource(source);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiedSource(undefined), 1500);
    } catch (error) {
      showError(getTranslationDictionary().copyError(String(error)));
    }
  }
  return (
    <button
      type="button"
      class="package-command"
      aria-label={attributeValue(
        translationDictionary().copyCommand(_props.source),
      )}
      onClick={() => void copy()}
    >
      <span class="package-command-text">$ pi install {_props.source}</span>
      <span
        class={`package-copy-feedback ${copied() ? "is-copied" : ""}`}
        aria-live="polite"
      >
        {copied() ? (
          <Check size={13} aria-hidden="true" />
        ) : (
          <Copy size={13} aria-hidden="true" />
        )}
      </span>
    </button>
  );
}

// Package discovery should fail promptly even if an older main process lacks handlers.
function request<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            getTranslationDictionary()[
              "Package service did not respond. Please retry."
            ],
          ),
        ),
      20000,
    );
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
function downloads(
  count: number,
  translationDictionary: ReturnType<typeof getTranslationDictionary>,
) {
  return translationDictionary.downloads(
    String(
      count >= 1e6
        ? `${+(count / 1e6).toFixed(1)}M`
        : count >= 1000
          ? `${+(count / 1000).toFixed(1)}k`
          : count,
    ),
  );
}
function relative(
  date: string,
  translationDictionary: ReturnType<typeof getTranslationDictionary>,
) {
  const days = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(date)) / 86400000),
  );
  if (!Number.isFinite(days)) return translationDictionary["Date unavailable"];
  return days < 1
    ? translationDictionary.today
    : days < 30
      ? translationDictionary.relativeDate(days, "d")
      : days < 365
        ? translationDictionary.relativeDate(Math.floor(days / 30), "mo")
        : translationDictionary.relativeDate(Math.floor(days / 365), "y");
}
function Badges(_props2: { types: PackageType[] }) {
  return (
    <span class="package-badges">
      {
        <For
          each={_props2.types.length ? _props2.types : ["package"]}
          keyed={(type) => type}
        >
          {(_item, _index) => (
            <span class={`package-badge package-${_item()}`}>{_item()}</span>
          )}
        </For>
      }
    </span>
  );
}
function Link(_props3: { url: string; children: JSX.Element }) {
  return (
    <a
      href={_props3.url}
      onClick={(e) => {
        e.preventDefault();
        rpc.send.openExternal({
          url: _props3.url,
        });
      }}
    >
      {_props3.children}
      <ExternalLink size={10} aria-hidden="true" />
    </a>
  );
}
function Preview(_props4: { url?: string | null }) {
  const [failed, setFailed] = createSignal(false);
  return (
    <>
      {_props4.url === undefined ? (
        <div class="package-preview skeleton" aria-hidden="true" />
      ) : (
        <div class="package-preview">
          {_props4.url && !failed() ? (
            <img
              src={_props4.url}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
            />
          ) : (
            <Package size={28} strokeWidth={1.25} aria-hidden="true" />
          )}
        </div>
      )}
    </>
  );
}
const SKELETON_KEYS = ["s0", "s1", "s2", "s3", "s4", "s5"];
// Mirrors .market-card markup; transparent placeholder text gives each bar its real line box.
function SkeletonCard() {
  return (
    <div class="market-card package-skeleton" aria-hidden="true">
      <div class="package-card-heading">
        <div class="package-preview skeleton" />
        <div class="package-content">
          <h2>
            <span class="skeleton">pi-package-name</span>
          </h2>
          <p class="package-meta">
            <span class="skeleton">publisher · 1.2k/mo · 3d ago</span>
          </p>
        </div>
      </div>
      <p class="package-description">
        <span class="skeleton">
          Package description placeholder text that spans two lines of the card
        </span>
      </p>
      <div class="package-details">
        <span class="package-badge skeleton">extension</span>
      </div>
      <div class="package-card-footer">
        <span class="package-command skeleton">pi install npm:package</span>
        <span class="package-skeleton-button skeleton">Install</span>
      </div>
    </div>
  );
}
function operation(source: string, ops: Record<string, PackageOpStatus>) {
  const matches = Object.values(ops).filter(
    (op) =>
      op.source === source ||
      (npmName(source) && npmName(op.source) === npmName(source)),
  );
  return matches.find((op) => op.status === "running") ?? matches.at(-1);
}
function OpError(_props5: { op?: PackageOpStatus }) {
  const failedOperation = createMemo(() => {
    const packageOperation = _props5.op;
    return packageOperation?.status === "error" ? packageOperation : undefined;
  });
  return (
    <Show when={failedOperation()}>
      {(packageOperation) => (
        <p class="package-op-error error" role="alert">
          <CircleAlert size={14} />
          {packageOperation().message}
        </p>
      )}
    </Show>
  );
}
export function Extensions() {
  const translationDictionary = useTranslationDictionary();
  const installed = useStore((s) => s.installed);
  const installedLoaded = useStore((s) => s.installedLoaded);
  const ops = useStore((s) => s.packageOps);
  const [tab, setTab] = createSignal<"marketplace" | "installed">(
    "marketplace",
  );
  const [query, setQuery] = createSignal("");
  const [search, setSearch] = createSignal("");
  const [supportedOnly, setSupportedOnly] = createSignal(true);
  const tooltip = useTooltip();
  const [retry, setRetry] = createSignal(0);
  const [items, setItems] = createSignal<MarketPackage[]>([]);
  const [previews, setPreviews] = createSignal<Record<string, string | null>>(
    {},
  );
  const [page, setPage] = createSignal(0);
  const [total, setTotal] = createSignal(0);
  const [resultQuery, setResultQuery] = createSignal<string>();
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string>();
  const [installedLoading, setInstalledLoading] = createSignal(true);
  const [installedError, setInstalledError] = createSignal<string>();
  const [installedRetry, setInstalledRetry] = createSignal(0);
  const packageResultsLabel = createMemo(() => {
    const completedQuery = resultQuery();
    return completedQuery === undefined
      ? undefined
      : translationDictionary().packageResults(total(), completedQuery);
  });
  createEffect(
    createMemo(() => [query()], {
      equals: shallow,
    }),
    () => {
      const _current = query();
      const timer = setTimeout(() => {
        setSearch(_current.trim());
        setPage(0);
      }, 300);
      return () => clearTimeout(timer);
    },
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry explicitly refreshes the request.
  createEffect(
    createMemo(() => [search(), page(), retry(), supportedOnly()], {
      equals: shallow,
    }),
    () => {
      const _current2 = search(),
        _current3 = page(),
        _current4 = supportedOnly();
      let cancelled = false;
      setLoading(true);
      setError(undefined);
      void request(
        rpc.request.searchPackages({
          query: _current2,
          page: _current3,
          supported: _current4,
        }),
      )
        .then(async (result) => {
          if (cancelled) return;
          setItems((previous) =>
            _current3 === 0
              ? result.items
              : [
                  ...previous,
                  ...result.items.filter(
                    (item) => !previous.some((p) => p.name === item.name),
                  ),
                ],
          );
          setTotal(result.total);
          setResultQuery(_current2);
          setLoading(false);
          for (let i = 0; i < result.items.length; i += 64) {
            if (cancelled) return;
            const names = result.items.slice(i, i + 64).map((p) => p.name);
            // Names absent from the response are settled as "no preview" so they stop shimmering.
            const settled = Object.fromEntries(names.map((n) => [n, null]));
            try {
              const images = await request(
                rpc.request.packagePreviews({
                  names,
                }),
              );
              if (!cancelled)
                setPreviews((previous) => ({
                  ...previous,
                  ...settled,
                  ...images,
                }));
            } catch {
              /* Preview failure leaves a neutral placeholder. */
              if (!cancelled)
                setPreviews((previous) => ({
                  ...previous,
                  ...settled,
                }));
            }
          }
        })
        .catch((e: unknown) => {
          if (!cancelled) {
            setError(String(e));
            setLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    },
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry explicitly refreshes the request.
  createEffect(
    createMemo(() => [installedRetry()], {
      equals: shallow,
    }),
    () => {
      let cancelled = false;
      const previous = useStore.getState().installed;
      setInstalledLoading(true);
      setInstalledError(undefined);
      void request(rpc.request.listInstalled())
        .then((next) => {
          if (!cancelled)
            useStore.setState((state) => ({
              installedLoaded: true,
              ...(state.installed === previous
                ? {
                    installed: next,
                  }
                : {}),
            }));
        })
        .catch((e: unknown) => {
          if (!cancelled) setInstalledError(String(e));
        })
        .finally(() => {
          if (!cancelled) setInstalledLoading(false);
        });
      return () => {
        cancelled = true;
      };
    },
  );
  function run(
    action: PackageOpStatus["action"],
    source: string,
    name?: string,
  ) {
    if (operation(source, useStore.getState().packageOps)?.status === "running")
      return;
    const opId = crypto.randomUUID();
    receivePackageOp({
      opId,
      source,
      action,
      status: "running",
    });
    try {
      if (action === "install")
        rpc.send.installPackage({
          opId,
          name: name ?? npmName(source) ?? source,
        });
      else if (action === "uninstall")
        rpc.send.uninstallPackage({
          opId,
          source,
        });
      else
        rpc.send.updatePackage({
          opId,
          source,
        });
    } catch (e) {
      receivePackageOp({
        opId,
        source,
        action,
        status: "error",
        message: String(e),
      });
    }
  }
  function selectTab(next: "marketplace" | "installed", focus = false) {
    setTab(next);
    if (focus) document.getElementById(`extensions-tab-${next}`)?.focus();
  }
  return (
    <ContentPage
      class="extensions-page"
      title={translationDictionary().Extensions}
      description={
        translationDictionary()["Make pi your own with community packages."]
      }
    >
      <div
        class="extensions-tabs"
        role="tablist"
        aria-label={attributeValue(translationDictionary().Extensions)}
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
            return;
          e.preventDefault();
          selectTab(
            e.key === "Home"
              ? "marketplace"
              : e.key === "End"
                ? "installed"
                : tab() === "installed"
                  ? "marketplace"
                  : "installed",
            true,
          );
        }}
      >
        {
          <For
            each={["marketplace", "installed"] as const}
            keyed={(name) => name}
          >
            {(_item2, _index2) => (
              <button
                type="button"
                id={`extensions-tab-${_item2()}`}
                role="tab"
                aria-selected={attributeValue(tab() === _item2())}
                aria-controls={attributeValue(`extensions-panel-${_item2()}`)}
                tabindex={tab() === _item2() ? 0 : -1}
                onClick={() => selectTab(_item2())}
              >
                {_item2() === "marketplace" ? (
                  <Puzzle size={15} />
                ) : (
                  <Download size={15} />
                )}
                {_item2() === "marketplace"
                  ? translationDictionary().Marketplace
                  : translationDictionary().Installed}
                {_item2() === "installed" && (
                  <span
                    class="package-count"
                    data-known={attributeValue(installedLoaded())}
                    aria-hidden={attributeValue(!installedLoaded())}
                  >
                    {installed().length}
                  </span>
                )}
              </button>
            )}
          </For>
        }
      </div>
      <section
        role="tabpanel"
        id={`extensions-panel-${tab()}`}
        aria-labelledby={attributeValue(`extensions-tab-${tab()}`)}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: ARIA tab panels must be reachable by keyboard.
        tabindex={0}
      >
        {tab() === "marketplace" ? (
          <>
            <SegmentedControl
              class="package-filter"
              aria-label={attributeValue(
                translationDictionary()["Package filter"],
              )}
              value={supportedOnly()}
              onChange={(value) => {
                setSupportedOnly(value);
                setItems([]);
                setPage(0);
              }}
              options={[
                {
                  value: true,
                  label: translationDictionary()["Supported by pig"],
                },
                {
                  value: false,
                  label: translationDictionary()["All packages"],
                },
              ]}
            />
            <SearchField
              aria-label={attributeValue(
                translationDictionary()["Search packages"],
              )}
              placeholder={translationDictionary()["Search packages…"]}
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              onClear={() => setQuery("")}
              clearLabel={translationDictionary()["Clear search"]}
            />
            <p class="package-results muted" role="status">
              {packageResultsLabel()}
            </p>
            <div
              class="package-list market-grid"
              aria-busy={attributeValue(loading())}
            >
              {
                <For each={items()} keyed={(pkg) => pkg.name}>
                  {(_item3, _index3) => {
                    const supported = createMemo(() =>
                      supportedExtension(_item3().name),
                    );
                    const installSource = createMemo(
                      () => `npm:${_item3().name}`,
                    );
                    const match = createMemo(() =>
                      installed().find(
                        (p) =>
                          p.source === installSource() ||
                          npmName(p.source) === _item3().name,
                      ),
                    );
                    const source = createMemo(
                      () => match()?.source ?? installSource(),
                    );
                    const op = createMemo(() => operation(source(), ops()));
                    const report = createMemo(() => {
                      const marketPackage = _item3(),
                        reportUrl = new URL(
                          "https://github.com/earendil-works/pi/issues/new",
                        );
                      reportUrl.search = new URLSearchParams({
                        template: "package-report.yml",
                        labels: "package-report",
                        title: `Package Report: ${marketPackage.name}`,
                        "package-name": marketPackage.name,
                        "package-version": marketPackage.version,
                      }).toString();
                      return reportUrl.toString();
                    });
                    return (
                      <article class="market-card">
                        <div class="package-card-heading">
                          <For
                            each={[
                              {
                                key: previews()[_item3().name] ?? _item3().name,
                              },
                            ]}
                            keyed={(_identity) => _identity.key}
                          >
                            {() => <Preview url={previews()[_item3().name]} />}
                          </For>
                          <div class="package-content">
                            <h2>{_item3().name}</h2>
                            <p class="package-meta">
                              {_item3().publisher ||
                                translationDictionary()[
                                  "Unknown publisher"
                                ]}{" "}
                              ·{" "}
                              {downloads(
                                _item3().monthlyDownloads,
                                translationDictionary(),
                              )}{" "}
                              ·{" "}
                              {relative(_item3().date, translationDictionary())}
                            </p>
                          </div>
                        </div>
                        <p
                          class="package-description"
                          aria-description={attributeValue(
                            _item3().description ||
                              translationDictionary()[
                                "No description provided."
                              ],
                          )}
                        >
                          {_item3().description ||
                            translationDictionary()["No description provided."]}
                        </p>
                        <div class="package-details">
                          <span class="package-badges">
                            <Badges types={_item3().types} />
                            <Show when={supported()}>
                              {(supportedPackage) => (
                                <span
                                  class="package-badge package-supported"
                                  aria-description={attributeValue(
                                    translationDictionary().verifiedVersion(
                                      supportedPackage().verified,
                                    ),
                                  )}
                                  {...tooltip(() => ({
                                    tier: "label",
                                    label:
                                      translationDictionary().verifiedVersion(
                                        supportedPackage().verified,
                                      ),
                                    side: "top",
                                  }))}
                                >
                                  pig
                                </span>
                              )}
                            </Show>
                          </span>
                          <div class="package-links">
                            <Show when={_item3().npmUrl}>
                              {(packageUrl) => (
                                <Link url={packageUrl()}>npm</Link>
                              )}
                            </Show>
                            <Show when={_item3().repoUrl}>
                              {(repositoryUrl) => (
                                <Link url={repositoryUrl()}>
                                  {translationDictionary().repo}
                                </Link>
                              )}
                            </Show>
                            <Link url={report()}>
                              {translationDictionary().report}
                            </Link>
                          </div>
                        </div>
                        <div class="package-card-footer">
                          <CopyCommand source={installSource()} />
                          <div class="package-actions">
                            {match() ? (
                              <ConfirmButton
                                class="primary package-uninstall"
                                aria-description={attributeValue(
                                  translationDictionary()[
                                    "This package will be removed from your pi configuration. Open chats will be reloaded."
                                  ],
                                )}
                                disabled={op()?.status === "running"}
                                aria-busy={attributeValue(
                                  op()?.status === "running",
                                )}
                                onConfirm={() => run("uninstall", source())}
                              >
                                <Trash2 size={13} />
                                {translationDictionary().Uninstall}
                              </ConfirmButton>
                            ) : (
                              <ConfirmButton
                                class="primary"
                                disabled={
                                  !installedLoaded() ||
                                  !!installedError() ||
                                  op()?.status === "running"
                                }
                                aria-busy={attributeValue(
                                  op()?.status === "running",
                                )}
                                aria-description={attributeValue(
                                  installedError()
                                    ? translationDictionary()[
                                        "Installed packages could not be checked"
                                      ]
                                    : translationDictionary()[
                                        "Packages can run code on your machine. Only install packages you trust."
                                      ],
                                )}
                                onConfirm={() =>
                                  run("install", source(), _item3().name)
                                }
                              >
                                <Download size={14} />

                                {translationDictionary().Install}
                              </ConfirmButton>
                            )}
                          </div>
                        </div>
                        <OpError op={op()} />
                      </article>
                    );
                  }}
                </For>
              }
              {loading() && !items().length && (
                <For each={SKELETON_KEYS} keyed={(key) => key}>
                  {(_item4, _index4) => <SkeletonCard />}
                </For>
              )}
            </div>
            <Show when={error()}>
              {(message) => (
                <ErrorState
                  message={message()}
                  retry={() => setRetry((count) => count + 1)}
                />
              )}
            </Show>
            {!loading() && !error() && !items().length && (
              <div class="package-empty">
                <Search size={28} />
                <h2>{translationDictionary()["No packages found"]}</h2>
                <p class="muted">
                  {translationDictionary()["Try a different name or keyword."]}
                </p>
                <button type="button" onClick={() => setQuery("")}>
                  {translationDictionary()["Clear search"]}
                </button>
              </div>
            )}
            {items().length > 0 && items().length < total() && !error() && (
              <div class="package-load-more">
                <Button
                  disabled={loading() || resultQuery() !== query().trim()}
                  aria-busy={attributeValue(loading())}
                  onClick={() => setPage((n) => n + 1)}
                >
                  {translationDictionary()["Load more"]}
                </Button>
                <span class="muted">
                  {translationDictionary().countOf(items().length, total())}
                </span>
              </div>
            )}
            <Show when={installedError()}>
              {(message) => (
                <ErrorState
                  message={translationDictionary().installedError(message())}
                  retry={() => setInstalledRetry((count) => count + 1)}
                />
              )}
            </Show>
          </>
        ) : (
          <>
            <p class="package-results muted">
              {
                translationDictionary()[
                  "Packages from your user and project configuration."
                ]
              }
            </p>
            <Show when={installedError()}>
              {(message) => (
                <ErrorState
                  message={message()}
                  retry={() => setInstalledRetry((count) => count + 1)}
                />
              )}
            </Show>
            {installedLoaded() && !installed().length && (
              <div class="package-empty">
                <Package size={32} />
                <h2>{translationDictionary()["No extensions installed"]}</h2>
                <p class="muted">
                  {
                    translationDictionary()[
                      "Find a package to extend your workflow."
                    ]
                  }
                </p>
                <Button
                  variant="primary"
                  onClick={() => selectTab("marketplace", true)}
                >
                  {translationDictionary()["Browse Marketplace"]}
                </Button>
              </div>
            )}
            <div
              class="package-list"
              aria-busy={attributeValue(installedLoading())}
            >
              {
                <For
                  each={installed()}
                  keyed={(pkg: InstalledPackage) =>
                    `${pkg.scope}:${pkg.source}`
                  }
                >
                  {(_item5, _index5) => {
                    const name = createMemo(() =>
                      npmName(_item5().source)
                        ? (_item5().name ??
                          npmName(_item5().source) ??
                          _item5().source)
                        : _item5().source,
                    );
                    const op = createMemo(() =>
                      operation(_item5().source, ops()),
                    );
                    return (
                      <article class="installed-card">
                        <div class="package-content">
                          <div class="installed-heading">
                            <h2>{name()}</h2>
                            <span class="package-scope">{_item5().scope}</span>
                          </div>
                          {_item5().version && (
                            <span class="package-meta">
                              v{_item5().version}
                            </span>
                          )}
                          {_item5().description && (
                            <p class="package-description">
                              {_item5().description}
                            </p>
                          )}
                          <Badges types={_item5().types} />
                          {_item5().updateAvailable && (
                            <span class="package-update">
                              <ArrowUpCircle size={13} />

                              {translationDictionary()["Update available"]}
                            </span>
                          )}
                          <OpError op={op()} />
                        </div>
                        <div class="package-actions">
                          {_item5().updateAvailable && (
                            <Button
                              variant="primary"
                              disabled={op()?.status === "running"}
                              aria-busy={attributeValue(
                                op()?.status === "running",
                              )}
                              onClick={() => run("update", _item5().source)}
                            >
                              <ArrowUpCircle size={14} />

                              {translationDictionary().Update}
                            </Button>
                          )}
                          <ConfirmButton
                            class="primary package-uninstall"
                            aria-description={attributeValue(
                              translationDictionary()[
                                "This package will be removed from your pi configuration. Open chats will be reloaded."
                              ],
                            )}
                            disabled={op()?.status === "running"}
                            aria-busy={attributeValue(
                              op()?.status === "running",
                            )}
                            onConfirm={() => run("uninstall", _item5().source)}
                          >
                            <Trash2 size={13} />

                            {translationDictionary().Uninstall}
                          </ConfirmButton>
                        </div>
                      </article>
                    );
                  }}
                </For>
              }
            </div>
          </>
        )}
      </section>
    </ContentPage>
  );
}
function ErrorState(_props6: { message: string; retry: () => void }) {
  const translationDictionary = useTranslationDictionary();
  return (
    <div class="package-error" role="alert">
      <CircleAlert size={18} />
      <div>
        <h2>{translationDictionary()["Couldn’t load packages"]}</h2>
        <p>{_props6.message}</p>
      </div>
      <Button onClick={() => _props6.retry()}>
        {translationDictionary().Retry}
      </Button>
    </div>
  );
}
