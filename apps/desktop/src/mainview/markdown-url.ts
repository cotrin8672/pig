import type { Element } from "hast";
import { isFileLink, isLocalImageLink } from "../shared/file-links";
import { sessionIdFromLink } from "../shared/session-links";

export type MarkdownUrlTransform = (
  url: string,
  key: string,
  node: Readonly<Element>,
) => string;

export function safeMarkdownUrl(url: string) {
  const prefix = url.split(/[/?#]/, 1)[0];
  const colon = prefix.indexOf(":");
  return colon < 0 ||
    /^(https?|ircs?|mailto|xmpp)$/i.test(prefix.slice(0, colon))
    ? url
    : "";
}

export const markdownUrl: MarkdownUrlTransform = (url, key, node) =>
  (key === "href" &&
    node.tagName === "a" &&
    (isFileLink(url) || sessionIdFromLink(url))) ||
  (key === "src" && node.tagName === "img" && isLocalImageLink(url))
    ? url
    : safeMarkdownUrl(url);
