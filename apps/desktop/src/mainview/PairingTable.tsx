/** @jsxImportSource @solidjs/web */

import { createMemo, createSignal, For } from "solid-js";
import { ContentPage } from "./ContentPage";
import { attributeValue } from "./element-attributes";
import { FolderPlus, Laptop, Monitor, Pencil } from "./lucide";
import { Presence, RemoveButton } from "./PairingDialogs";
import { InlineRename } from "./patterns/InlineRename";
import { SettingsCard } from "./patterns/SettingsCard";
import { Button } from "./primitives/Button";
import { IconButton } from "./primitives/IconButton";
import { SearchField } from "./primitives/SearchField";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { Switch } from "./primitives/Switch";
import "./remote-pairing-table.css";
const LABEL = "他のPCからの接続を許可";
interface Row {
  id: string;
  name: string;
  out: boolean;
  online?: boolean;
  seen?: string;
  sidebar?: string;
}

/** Adopted layout: one table for both directions. */
export function PairingTable(p: {
  rows: Row[];
  allow: boolean;
  disabled?: boolean;
  notice?: string;
  description?: string;
  leaving?: string[];
  setAllow: (allow: boolean) => void;
  openConnect: () => void;
  openInvite: () => void;
  addProjects?: (id: string) => void;
  removeHost: (id: string) => void;
  removeDevice: (id: string) => void;
  rename: (id: string, name: string) => void;
}) {
  const [query, setQuery] = createSignal("");
  const [renaming, setRenaming] = createSignal<string>();
  const [filter, setFilter] = createSignal<"all" | "out" | "in">("all");
  const rows = createMemo(() =>
    p.rows.filter(
      (row) =>
        (filter() === "all" || row.out === (filter() === "out")) &&
        row.name.toLowerCase().includes(query().trim().toLowerCase()),
    ),
  );
  return (
    <ContentPage
      title="Pairing"
      class="settings-page layout-wide"
      description={
        p.description ??
        "招待コードで自分のPC同士を接続し、登録済みのPCを管理します。"
      }
      actions={
        <label class="layout-switch">
          <span>{LABEL}</span>
          <Switch
            aria-label={attributeValue(LABEL)}
            checked={p.allow}
            disabled={p.disabled}
            onChange={(event) => p.setAllow(event.currentTarget.checked)}
          />
        </label>
      }
    >
      <div class="table-toolbar">
        <SearchField
          class="table-search"
          placeholder="PCを検索"
          aria-label="PCを検索"
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onClear={() => setQuery("")}
          clearLabel="検索を消去"
        />
        <SegmentedControl
          aria-label="向き"
          value={filter()}
          onChange={setFilter}
          options={[
            {
              value: "all",
              label: "すべて",
            },
            {
              value: "out",
              label: "接続先",
            },
            {
              value: "in",
              label: "接続元",
            },
          ]}
        />
        <span class="table-spacer" />
        <Button disabled={p.disabled} onClick={p.openConnect}>
          PCに接続…
        </Button>
        <Button
          variant="primary"
          disabled={!p.allow || p.disabled}
          onClick={p.openInvite}
        >
          PCを追加…
        </Button>
      </div>
      <SettingsCard class="table-card">
        <table class="pairing-table">
          <thead>
            <tr>
              <th>PC</th>
              <th>向き</th>
              <th>状態</th>
              <th>最終接続</th>
              <th>サイドバー</th>
              <th aria-label="操作" />
            </tr>
          </thead>
          <tbody>
            {
              <For each={rows()} keyed={(row) => `${row.out}:${row.id}`}>
                {(_item, _index) => (
                  <tr
                    data-leaving={attributeValue(
                      p.leaving?.includes(_item().id) || undefined,
                    )}
                  >
                    <td>
                      <span class="table-name">
                        {_item().out ? (
                          <Monitor size={14} aria-hidden="true" />
                        ) : (
                          <Laptop size={14} aria-hidden="true" />
                        )}
                        {renaming() === `${_item().out}:${_item().id}` ? (
                          <InlineRename
                            value={_item().name}
                            label="PC名"
                            allowEmpty
                            onCommit={(name) => p.rename(_item().id, name)}
                            onDone={() => setRenaming(undefined)}
                          />
                        ) : (
                          _item().name
                        )}
                      </span>
                    </td>
                    <td>
                      <span
                        class="table-dir"
                        data-out={attributeValue(_item().out || undefined)}
                      >
                        {_item().out ? "接続先" : "接続元"}
                      </span>
                    </td>
                    <td>
                      <span class="mac-row-detail">
                        {_item().online === undefined ? (
                          "登録済み"
                        ) : (
                          <Presence online={!!_item().online} />
                        )}
                      </span>
                    </td>
                    <td class="table-muted">{_item().seen || "—"}</td>
                    <td class="table-muted">{_item().sidebar ?? "—"}</td>
                    <td>
                      <span class="mac-row-actions">
                        {_item().out && p.addProjects && (
                          <IconButton
                            aria-label="Projectを選ぶ"
                            disabled={_item().online === false}
                            onClick={() => p.addProjects?.(_item().id)}
                          >
                            <FolderPlus size={14} aria-hidden="true" />
                          </IconButton>
                        )}
                        <IconButton
                          aria-label="名前を変更"
                          aria-description={attributeValue(_item().name)}
                          disabled={p.disabled}
                          onClick={() =>
                            setRenaming(`${_item().out}:${_item().id}`)
                          }
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </IconButton>
                        <RemoveButton
                          name={_item().name}
                          onRemove={() =>
                            _item().out
                              ? p.removeHost(_item().id)
                              : p.removeDevice(_item().id)
                          }
                        />
                      </span>
                    </td>
                  </tr>
                )}
              </For>
            }
          </tbody>
        </table>
        {(p.notice || !rows().length) && (
          <p class="settings-empty" role="status">
            {p.notice ?? "該当するPCはありません。"}
          </p>
        )}
      </SettingsCard>
    </ContentPage>
  );
}
