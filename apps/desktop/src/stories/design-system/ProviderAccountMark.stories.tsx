/** @jsxImportSource @solidjs/web */

import { For } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { ProviderIcon } from "../../mainview/ProviderIcon";
import { accountColorSlot } from "../../shared/account-models";
import type { ProviderInfo } from "../../shared/rpc-schema";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";

// Claude and OpenAI have several accounts; Google has one and stays unmarked.
const provider = (id: string, name: string, accounts: string[]) =>
  ({
    id,
    name,
    configured: true,
    accountLabel: "個人",
    accounts: accounts.map((label, index) => ({
      id: `${id}-${index}`,
      label,
      configured: true,
    })),
  }) as unknown as ProviderInfo;
const providers = [
  provider("anthropic", "Claude", ["仕事", "チーム"]),
  provider("openai", "OpenAI", ["組織"]),
  provider("google", "Google", []),
];
const accounts = providers.flatMap((p) => [
  {
    provider: p.id,
    label: `${p.name} · 個人`,
    accountId: undefined as string | undefined,
  },
  ...(p.accounts ?? []).map((a) => ({
    provider: p.id,
    label: `${p.name} · ${a.label}`,
    accountId: a.id,
  })),
]);

export default {
  title: "Design System/Domain/ProviderAccountMark",
  component: ProviderIcon,
  parameters: { gallery: true },
} satisfies Meta<typeof ProviderIcon>;

export const Accounts = {
  name: "アカウントの色",
  render: () => (
    <PrimitiveSpecimen
      layer="Domain"
      title="ProviderIcon accountColor"
      intro="同じProviderに複数アカウントがある時だけ、アカウント順の識別色（--ds-pc-*、20%）を丸く敷く。ブランド色はそのまま。1つだけのProviderには付けない。"
      context="モデル選択・使用量・アカウント一覧"
      variants={[12, 14, 16].map((size) => ({
        label: `${size}px`,
        sample: (
          <span class="ds-specimen-line">
            <For each={accounts}>
              {(account) => (
                <ProviderIcon
                  provider={account.provider}
                  size={size}
                  accountColor={accountColorSlot(
                    providers,
                    account.provider,
                    account.accountId,
                  )}
                />
              )}
            </For>
          </span>
        ),
      }))}
    >
      <For each={accounts}>
        {(account) => (
          <div class="ds-specimen-line">
            <ProviderIcon
              provider={account.provider}
              size={16}
              accountColor={accountColorSlot(
                providers,
                account.provider,
                account.accountId,
              )}
            />
            {account.label}
          </div>
        )}
      </For>
    </PrimitiveSpecimen>
  ),
};
