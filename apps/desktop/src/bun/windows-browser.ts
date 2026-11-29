import { dlopen, ptr } from "bun:ffi";
import { isAbsolute } from "node:path";

export function defaultWindowsBrowser() {
  const { symbols, close } = dlopen("shlwapi.dll", {
    AssocQueryStringW: {
      args: ["u32", "u32", "ptr", "ptr", "ptr", "ptr"],
      returns: "i32",
    },
  });
  try {
    const protocol = Buffer.from("https\0", "utf16le");
    const output = Buffer.alloc(32768 * 2);
    const length = new Uint32Array([output.length / 2]);
    // Query the HTTPS handler, not the .html association (which can be an editor).
    const result = symbols.AssocQueryStringW(
      0x1000, // ASSOCF_IS_PROTOCOL
      2, // ASSOCSTR_EXECUTABLE
      ptr(protocol),
      null,
      ptr(output),
      ptr(length),
    );
    const path = output.toString("utf16le", 0, (length[0] - 1) * 2);
    if (result !== 0 || !isAbsolute(path))
      throw new Error("Could not find the default browser.");
    return path;
  } finally {
    close();
  }
}
