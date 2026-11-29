/** @jsxImportSource @solidjs/web */
import { Dynamic, type JSX } from "@solidjs/web";
import * as nodes from "lucide";
import { type Component, For, omit } from "solid-js";

type NodeAttributes = Record<string, string | number>;
type IconNode = readonly (readonly [string, NodeAttributes])[];
export type LucideIcon = Component<
  JSX.IntrinsicElements["svg"] & {
    size?: number | string;
    color?: string;
    strokeWidth?: number | string;
  }
>;
export function createLucideIcon(name: string, children: IconNode): LucideIcon {
  const face = `lucide lucide-${name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
  return (props) => {
    const attributes = omit(
      props,
      "size",
      "color",
      "strokeWidth",
      "class",
      "children",
    );
    return (
      // biome-ignore lint/a11y/noSvgWithoutTitle: The caller supplies the accessible name or aria-hidden through native attributes.
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={props.size ?? 24}
        height={props.size ?? 24}
        viewBox="0 0 24 24"
        fill="none"
        stroke={props.color ?? "currentColor"}
        stroke-width={props.strokeWidth ?? 2}
        stroke-linecap="round"
        stroke-linejoin="round"
        class={props.class ? `${face} ${props.class}` : face}
        {...attributes}
      >
        <For each={children}>
          {([tag, attributes]) => (
            <Dynamic
              component={tag as keyof JSX.IntrinsicElements}
              {...omit(attributes, "key")}
            />
          )}
        </For>
        {props.children}
      </svg>
    );
  };
}
export const Aperture = createLucideIcon("Aperture", nodes.Aperture[2] ?? []);
export const AppWindow = createLucideIcon(
  "AppWindow",
  nodes.AppWindow[2] ?? [],
);
export const Archive = createLucideIcon("Archive", nodes.Archive[2] ?? []);
export const ArrowDown = createLucideIcon(
  "ArrowDown",
  nodes.ArrowDown[2] ?? [],
);
export const ArrowLeft = createLucideIcon(
  "ArrowLeft",
  nodes.ArrowLeft[2] ?? [],
);
export const ArrowRight = createLucideIcon(
  "ArrowRight",
  nodes.ArrowRight[2] ?? [],
);
export const ArrowUp = createLucideIcon("ArrowUp", nodes.ArrowUp[2] ?? []);
export const ArrowUpCircle = createLucideIcon(
  "CircleArrowUp",
  nodes.ArrowUpCircle[2] ?? [],
);
export const Bell = createLucideIcon("Bell", nodes.Bell[2] ?? []);
export const Ticket = createLucideIcon("Ticket", nodes.Ticket[2] ?? []);
export const Grid2X2 = createLucideIcon("Grid2x2", nodes.Grid2x2[2] ?? []);
export const Maximize2 = createLucideIcon(
  "Maximize2",
  nodes.Maximize2[2] ?? [],
);
export const Minimize2 = createLucideIcon(
  "Minimize2",
  nodes.Minimize2[2] ?? [],
);
export const PanelsTopLeft = createLucideIcon(
  "PanelsTopLeft",
  nodes.PanelsTopLeft[2] ?? [],
);
export const Rows3 = createLucideIcon("Rows3", nodes.Rows3[2] ?? []);
export const PanelRightClose = createLucideIcon(
  "PanelRightClose",
  nodes.PanelRightClose[2] ?? [],
);
export const PanelRightOpen = createLucideIcon(
  "PanelRightOpen",
  nodes.PanelRightOpen[2] ?? [],
);
export const PanelTop = createLucideIcon("PanelTop", nodes.PanelTop[2] ?? []);
export const Gauge = createLucideIcon("Gauge", nodes.Gauge[2] ?? []);
export const Globe = createLucideIcon("Globe", nodes.Globe[2] ?? []);
export const GitBranch = createLucideIcon(
  "GitBranch",
  nodes.GitBranch[2] ?? [],
);
export const BookOpen = createLucideIcon("BookOpen", nodes.BookOpen[2] ?? []);
export const Bot = createLucideIcon("Bot", nodes.Bot[2] ?? []);
export const Box = createLucideIcon("Box", nodes.Box[2] ?? []);
export const Brackets = createLucideIcon("Brackets", nodes.Brackets[2] ?? []);
export const Brain = createLucideIcon("Brain", nodes.Brain[2] ?? []);
export const CalendarClock = createLucideIcon(
  "CalendarClock",
  nodes.CalendarClock[2] ?? [],
);
export const ChartColumn = createLucideIcon(
  "ChartColumn",
  nodes.ChartColumn[2] ?? [],
);
export const Check = createLucideIcon("Check", nodes.Check[2] ?? []);
export const CheckCheck = createLucideIcon(
  "CheckCheck",
  nodes.CheckCheck[2] ?? [],
);
export const ChevronDown = createLucideIcon(
  "ChevronDown",
  nodes.ChevronDown[2] ?? [],
);
export const ChevronLeft = createLucideIcon(
  "ChevronLeft",
  nodes.ChevronLeft[2] ?? [],
);
export const ChevronRight = createLucideIcon(
  "ChevronRight",
  nodes.ChevronRight[2] ?? [],
);
export const ChevronUp = createLucideIcon(
  "ChevronUp",
  nodes.ChevronUp[2] ?? [],
);
export const CircleAlert = createLucideIcon(
  "CircleAlert",
  nodes.CircleAlert[2] ?? [],
);
export const CircleCheck = createLucideIcon(
  "CircleCheck",
  nodes.CircleCheck[2] ?? [],
);
export const CircleHelp = createLucideIcon(
  "CircleHelp",
  nodes.CircleHelp[2] ?? [],
);
export const CircleMinus = createLucideIcon(
  "CircleMinus",
  nodes.CircleMinus[2] ?? [],
);
export const CirclePlus = createLucideIcon(
  "CirclePlus",
  nodes.CirclePlus[2] ?? [],
);
export const CircleStop = createLucideIcon(
  "CircleStop",
  nodes.CircleStop[2] ?? [],
);
export const CircleX = createLucideIcon("CircleX", nodes.CircleX[2] ?? []);
export const ClipboardPaste = createLucideIcon(
  "ClipboardPaste",
  nodes.ClipboardPaste[2] ?? [],
);
export const Clock = createLucideIcon("Clock", nodes.Clock[2] ?? []);
export const Clock3 = createLucideIcon("Clock3", nodes.Clock3[2] ?? []);
export const Columns2 = createLucideIcon("Columns2", nodes.Columns2[2] ?? []);
export const Copy = createLucideIcon("Copy", nodes.Copy[2] ?? []);
export const CornerDownRight = createLucideIcon(
  "CornerDownRight",
  nodes.CornerDownRight[2] ?? [],
);
export const Crosshair = createLucideIcon(
  "Crosshair",
  nodes.Crosshair[2] ?? [],
);
export const Download = createLucideIcon("Download", nodes.Download[2] ?? []);
export const ExternalLink = createLucideIcon(
  "ExternalLink",
  nodes.ExternalLink[2] ?? [],
);
export const File = createLucideIcon("File", nodes.File[2] ?? []);
export const FileArchive = createLucideIcon(
  "FileArchive",
  nodes.FileArchive[2] ?? [],
);
export const FileAudio = createLucideIcon(
  "FileAudio",
  nodes.FileAudio[2] ?? [],
);
export const FileCode = createLucideIcon("FileCode", nodes.FileCode[2] ?? []);
export const FileCode2 = createLucideIcon(
  "FileCode2",
  nodes.FileCode2[2] ?? [],
);
export const FileCog = createLucideIcon("FileCog", nodes.FileCog[2] ?? []);
export const FileDiff = createLucideIcon("FileDiff", nodes.FileDiff[2] ?? []);
export const FileImage = createLucideIcon(
  "FileImage",
  nodes.FileImage[2] ?? [],
);
export const FileJson = createLucideIcon("FileJson", nodes.FileJson[2] ?? []);
export const FileMinus = createLucideIcon(
  "FileMinus",
  nodes.FileMinus[2] ?? [],
);
export const FilePen = createLucideIcon("FilePen", nodes.FilePen[2] ?? []);
export const FilePlus = createLucideIcon("FilePlus", nodes.FilePlus[2] ?? []);
export const FileSpreadsheet = createLucideIcon(
  "FileSpreadsheet",
  nodes.FileSpreadsheet[2] ?? [],
);
export const FileText = createLucideIcon("FileText", nodes.FileText[2] ?? []);
export const FileType = createLucideIcon("FileType", nodes.FileType[2] ?? []);
export const Presentation = createLucideIcon(
  "Presentation",
  nodes.Presentation[2] ?? [],
);
export const FileUp = createLucideIcon("FileUp", nodes.FileUp[2] ?? []);
export const FileVideo = createLucideIcon(
  "FileVideo",
  nodes.FileVideo[2] ?? [],
);
export const Flame = createLucideIcon("Flame", nodes.Flame[2] ?? []);
export const FoldVertical = createLucideIcon(
  "FoldVertical",
  nodes.FoldVertical[2] ?? [],
);
export const Folder = createLucideIcon("Folder", nodes.Folder[2] ?? []);
export const FolderOpen = createLucideIcon(
  "FolderOpen",
  nodes.FolderOpen[2] ?? [],
);
export const FolderPlus = createLucideIcon(
  "FolderPlus",
  nodes.FolderPlus[2] ?? [],
);
export const FolderSymlink = createLucideIcon(
  "FolderSymlink",
  nodes.FolderSymlink[2] ?? [],
);
export const Ghost = createLucideIcon("Ghost", nodes.Ghost[2] ?? []);
export const GripVertical = createLucideIcon(
  "GripVertical",
  nodes.GripVertical[2] ?? [],
);
export const Hash = createLucideIcon("Hash", nodes.Hash[2] ?? []);
export const Image = createLucideIcon("Image", nodes.Image[2] ?? []);
export const Import = createLucideIcon("Import", nodes.Import[2] ?? []);
export const Info = createLucideIcon("Info", nodes.Info[2] ?? []);
export const Keyboard = createLucideIcon("Keyboard", nodes.Keyboard[2] ?? []);
export const Laptop = createLucideIcon("Laptop", nodes.Laptop[2] ?? []);
export const Layers = createLucideIcon("Layers", nodes.Layers[2] ?? []);
export const LayoutGrid = createLucideIcon(
  "LayoutGrid",
  nodes.LayoutGrid[2] ?? [],
);
export const Lightbulb = createLucideIcon(
  "Lightbulb",
  nodes.Lightbulb[2] ?? [],
);
export const Link2 = createLucideIcon("Link2", nodes.Link2[2] ?? []);
export const ListChecks = createLucideIcon(
  "ListChecks",
  nodes.ListChecks[2] ?? [],
);
export const ListEnd = createLucideIcon("ListEnd", nodes.ListEnd[2] ?? []);
export const LoaderCircle = createLucideIcon(
  "LoaderCircle",
  nodes.LoaderCircle[2] ?? [],
);
export const Lock = createLucideIcon("Lock", nodes.Lock[2] ?? []);
export const LogIn = createLucideIcon("LogIn", nodes.LogIn[2] ?? []);
export const LogOut = createLucideIcon("LogOut", nodes.LogOut[2] ?? []);
export const MessageCircleQuestion = createLucideIcon(
  "MessageCircleQuestion",
  nodes.MessageCircleQuestion[2] ?? [],
);
export const MessageSquare = createLucideIcon(
  "MessageSquare",
  nodes.MessageSquare[2] ?? [],
);
export const MessageSquareQuote = createLucideIcon(
  "MessageSquareQuote",
  nodes.MessageSquareQuote[2] ?? [],
);
export const MessageSquareText = createLucideIcon(
  "MessageSquareText",
  nodes.MessageSquareText[2] ?? [],
);
export const MessageSquareWarning = createLucideIcon(
  "MessageSquareWarning",
  nodes.MessageSquareWarning[2] ?? [],
);
export const Minus = createLucideIcon("Minus", nodes.Minus[2] ?? []);
export const Monitor = createLucideIcon("Monitor", nodes.Monitor[2] ?? []);
export const MoreHorizontal = createLucideIcon(
  "Ellipsis",
  nodes.MoreHorizontal[2] ?? [],
);
export const Network = createLucideIcon("Network", nodes.Network[2] ?? []);
export const OctagonAlert = createLucideIcon(
  "OctagonAlert",
  nodes.OctagonAlert[2] ?? [],
);
export const Package = createLucideIcon("Package", nodes.Package[2] ?? []);
export const Palette = createLucideIcon("Palette", nodes.Palette[2] ?? []);
export const PanelLeft = createLucideIcon(
  "PanelLeft",
  nodes.PanelLeft[2] ?? [],
);
export const Paperclip = createLucideIcon(
  "Paperclip",
  nodes.Paperclip[2] ?? [],
);
export const Pencil = createLucideIcon("Pencil", nodes.Pencil[2] ?? []);
export const PencilLine = createLucideIcon(
  "PencilLine",
  nodes.PencilLine[2] ?? [],
);
export const Pin = createLucideIcon("Pin", nodes.Pin[2] ?? []);
export const PinOff = createLucideIcon("PinOff", nodes.PinOff[2] ?? []);
export const Play = createLucideIcon("Play", nodes.Play[2] ?? []);
export const Plug = createLucideIcon("Plug", nodes.Plug[2] ?? []);
export const Plus = createLucideIcon("Plus", nodes.Plus[2] ?? []);
export const Puzzle = createLucideIcon("Puzzle", nodes.Puzzle[2] ?? []);
export const Quote = createLucideIcon("Quote", nodes.Quote[2] ?? []);
export const RefreshCw = createLucideIcon(
  "RefreshCw",
  nodes.RefreshCw[2] ?? [],
);
export const Repeat = createLucideIcon("Repeat", nodes.Repeat[2] ?? []);
export const Replace = createLucideIcon("Replace", nodes.Replace[2] ?? []);
export const RotateCcw = createLucideIcon(
  "RotateCcw",
  nodes.RotateCcw[2] ?? [],
);
export const RotateCw = createLucideIcon("RotateCw", nodes.RotateCw[2] ?? []);
export const Rows2 = createLucideIcon("Rows2", nodes.Rows2[2] ?? []);
export const Search = createLucideIcon("Search", nodes.Search[2] ?? []);
export const SendHorizontal = createLucideIcon(
  "SendHorizontal",
  nodes.SendHorizontal[2] ?? [],
);
export const Settings = createLucideIcon("Settings", nodes.Settings[2] ?? []);
export const Settings2 = createLucideIcon(
  "Settings2",
  nodes.Settings2[2] ?? [],
);
export const Shapes = createLucideIcon("Shapes", nodes.Shapes[2] ?? []);
export const ShieldAlert = createLucideIcon(
  "ShieldAlert",
  nodes.ShieldAlert[2] ?? [],
);
export const SlidersHorizontal = createLucideIcon(
  "SlidersHorizontal",
  nodes.SlidersHorizontal[2] ?? [],
);
export const Sparkles = createLucideIcon("Sparkles", nodes.Sparkles[2] ?? []);
export const Split = createLucideIcon("Split", nodes.Split[2] ?? []);
export const Square = createLucideIcon("Square", nodes.Square[2] ?? []);
export const SquareFunction = createLucideIcon(
  "SquareFunction",
  nodes.SquareFunction[2] ?? [],
);
export const SquarePen = createLucideIcon(
  "SquarePen",
  nodes.SquarePen[2] ?? [],
);
export const SquareSlash = createLucideIcon(
  "SquareSlash",
  nodes.SquareSlash[2] ?? [],
);
export const Tag = createLucideIcon("Tag", nodes.Tag[2] ?? []);
export const Terminal = createLucideIcon("Terminal", nodes.Terminal[2] ?? []);
export const Trash2 = createLucideIcon("Trash2", nodes.Trash2[2] ?? []);
export const TriangleAlert = createLucideIcon(
  "TriangleAlert",
  nodes.TriangleAlert[2] ?? [],
);
export const Type = createLucideIcon("Type", nodes.Type[2] ?? []);
export const Variable = createLucideIcon("Variable", nodes.Variable[2] ?? []);
export const X = createLucideIcon("X", nodes.X[2] ?? []);
export const Zap = createLucideIcon("Zap", nodes.Zap[2] ?? []);
