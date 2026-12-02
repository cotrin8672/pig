import { runPackageTask } from "./packages";

try {
  const value = await runPackageTask(process.argv[2], process.argv[3]);
  process.send?.({ value });
} catch (error) {
  process.send?.({
    error: error instanceof Error ? error.message : String(error),
  });
} finally {
  process.disconnect?.();
}
