import { expect, test } from "bun:test";
import { accountColorSlot } from "./account-models";
import type { ProviderInfo } from "./rpc-schema";

const provider = (id: string, accounts: string[]) =>
  ({
    id,
    name: id,
    configured: true,
    accounts: accounts.map((accountId) => ({
      id: accountId,
      label: accountId,
      configured: true,
    })),
  }) as unknown as ProviderInfo;

test("account colours only mark providers with several accounts, by account order", () => {
  const providers = [
    provider("anthropic", ["work", "team"]),
    provider("google", []),
  ];
  expect(accountColorSlot(providers, "anthropic")).toBe("1");
  expect(accountColorSlot(providers, "anthropic", "work")).toBe("2");
  expect(accountColorSlot(providers, "anthropic", "team")).toBe("3");
  expect(accountColorSlot(providers, "anthropic", "gone")).toBeUndefined();
  expect(accountColorSlot(providers, "google")).toBeUndefined();
  expect(accountColorSlot(providers, "missing")).toBeUndefined();
});
