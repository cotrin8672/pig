import { accountColorSlot } from "../shared/account-models";
import { useStore } from "./store";

/** `ProviderIcon accountColor` for an account; undefined while its provider has only one. */
export function useAccountColor() {
  const providers = useStore((s) => s.bootstrap.providers);
  return (provider: string, accountId?: string) =>
    accountColorSlot(providers(), provider, accountId);
}
