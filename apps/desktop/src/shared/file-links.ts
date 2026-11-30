export type FileReveal = { path: string } | { href: string; cwd?: string };
export type ProjectFile = { href: string; cwd: string };

export function isFileLink(href: string) {
  return (
    !!href &&
    (/^(?:file:\/\/|[a-z]:(?:[\\/]|%5c)|\\\\)/i.test(href) ||
      !/^(?:[?#]|[\\/]{2}|[a-z][a-z\d+.-]*:)/i.test(href))
  );
}

export function localImageType(path: string) {
  const ext = /\.(png|jpe?g|gif|webp)$/i.exec(path)?.[1].toLowerCase();
  return ext ? `image/${ext === "jpg" ? "jpeg" : ext}` : undefined;
}

export const isHtmlPath = (path: string) => /\.html?$/i.test(path);

export function fileLinkPathname(href: string) {
  if (!isFileLink(href)) return "";
  try {
    return decodeURIComponent(href.split(/[?#]/, 1)[0]);
  } catch {
    return "";
  }
}

export function isLocalImageLink(href: string) {
  return localImageType(fileLinkPathname(href)) !== undefined;
}
