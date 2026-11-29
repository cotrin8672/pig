import { defaultUrlTransform, type UrlTransform } from "react-markdown";
import {
  fileLinkPathname,
  isFileLink,
  localImageType,
} from "../shared/file-links";
import { sessionIdFromLink } from "../shared/session-links";

export const markdownUrl: UrlTransform = (url, key, node) =>
  (key === "href" &&
    node.tagName === "a" &&
    (isFileLink(url) || sessionIdFromLink(url))) ||
  (key === "src" &&
    node.tagName === "img" &&
    localImageType(fileLinkPathname(url)))
    ? url
    : defaultUrlTransform(url);
