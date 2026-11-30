import type { LucideIcon, LucideIconData } from "@lucide/solid";
// shortcut: upstream lacks a Bun-compatible Icon export; remove the patch when supplied.
import Icon from "@lucide/solid/Icon";
import * as nodes from "lucide";

type IconNode = readonly (readonly [string, Record<string, string | number>])[];
function icon(name: string, node: IconNode): LucideIcon {
  // Published Icon only maps the geometry, but its types reject Lucide's readonly tuples.
  const data = {
    name: name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(),
    size: 24,
    node,
  } as unknown as LucideIconData;
  return (props) => <Icon icon={data} aria-hidden={undefined} {...props} />;
}

export type { LucideIcon };
export { icon as createLucideIcon };

export const Aperture = icon("Aperture", nodes.Aperture[2] ?? []);
export const AppWindow = icon("AppWindow", nodes.AppWindow[2] ?? []);
export const Archive = icon("Archive", nodes.Archive[2] ?? []);
export const ArrowDown = icon("ArrowDown", nodes.ArrowDown[2] ?? []);
export const ArrowLeft = icon("ArrowLeft", nodes.ArrowLeft[2] ?? []);
export const ArrowRight = icon("ArrowRight", nodes.ArrowRight[2] ?? []);
export const ArrowUp = icon("ArrowUp", nodes.ArrowUp[2] ?? []);
export const ArrowUpCircle = icon(
  "CircleArrowUp",
  nodes.ArrowUpCircle[2] ?? [],
);
export const Bell = icon("Bell", nodes.Bell[2] ?? []);
export const Ticket = icon("Ticket", nodes.Ticket[2] ?? []);
export const Grid2X2 = icon("Grid2x2", nodes.Grid2x2[2] ?? []);
export const Maximize2 = icon("Maximize2", nodes.Maximize2[2] ?? []);
export const Minimize2 = icon("Minimize2", nodes.Minimize2[2] ?? []);
export const PanelsTopLeft = icon(
  "PanelsTopLeft",
  nodes.PanelsTopLeft[2] ?? [],
);
export const Rows3 = icon("Rows3", nodes.Rows3[2] ?? []);
export const PanelRightClose = icon(
  "PanelRightClose",
  nodes.PanelRightClose[2] ?? [],
);
export const PanelRightOpen = icon(
  "PanelRightOpen",
  nodes.PanelRightOpen[2] ?? [],
);
export const PanelTop = icon("PanelTop", nodes.PanelTop[2] ?? []);
export const Gauge = icon("Gauge", nodes.Gauge[2] ?? []);
export const Globe = icon("Globe", nodes.Globe[2] ?? []);
export const GitBranch = icon("GitBranch", nodes.GitBranch[2] ?? []);
export const BookOpen = icon("BookOpen", nodes.BookOpen[2] ?? []);
export const Bot = icon("Bot", nodes.Bot[2] ?? []);
export const Box = icon("Box", nodes.Box[2] ?? []);
export const Brackets = icon("Brackets", nodes.Brackets[2] ?? []);
export const Brain = icon("Brain", nodes.Brain[2] ?? []);
export const CalendarClock = icon(
  "CalendarClock",
  nodes.CalendarClock[2] ?? [],
);
export const ChartColumn = icon("ChartColumn", nodes.ChartColumn[2] ?? []);
export const Check = icon("Check", nodes.Check[2] ?? []);
export const CheckCheck = icon("CheckCheck", nodes.CheckCheck[2] ?? []);
export const ChevronDown = icon("ChevronDown", nodes.ChevronDown[2] ?? []);
export const ChevronLeft = icon("ChevronLeft", nodes.ChevronLeft[2] ?? []);
export const ChevronRight = icon("ChevronRight", nodes.ChevronRight[2] ?? []);
export const ChevronUp = icon("ChevronUp", nodes.ChevronUp[2] ?? []);
export const CircleAlert = icon("CircleAlert", nodes.CircleAlert[2] ?? []);
export const CircleCheck = icon("CircleCheck", nodes.CircleCheck[2] ?? []);
export const CircleHelp = icon("CircleHelp", nodes.CircleHelp[2] ?? []);
export const CircleMinus = icon("CircleMinus", nodes.CircleMinus[2] ?? []);
export const CirclePlus = icon("CirclePlus", nodes.CirclePlus[2] ?? []);
export const CircleStop = icon("CircleStop", nodes.CircleStop[2] ?? []);
export const CircleX = icon("CircleX", nodes.CircleX[2] ?? []);
export const ClipboardPaste = icon(
  "ClipboardPaste",
  nodes.ClipboardPaste[2] ?? [],
);
export const Clock = icon("Clock", nodes.Clock[2] ?? []);
export const Clock3 = icon("Clock3", nodes.Clock3[2] ?? []);
export const Columns2 = icon("Columns2", nodes.Columns2[2] ?? []);
export const Copy = icon("Copy", nodes.Copy[2] ?? []);
export const CornerDownRight = icon(
  "CornerDownRight",
  nodes.CornerDownRight[2] ?? [],
);
export const Crosshair = icon("Crosshair", nodes.Crosshair[2] ?? []);
export const Download = icon("Download", nodes.Download[2] ?? []);
export const ExternalLink = icon("ExternalLink", nodes.ExternalLink[2] ?? []);
export const File = icon("File", nodes.File[2] ?? []);
export const FileArchive = icon("FileArchive", nodes.FileArchive[2] ?? []);
export const FileAudio = icon("FileAudio", nodes.FileAudio[2] ?? []);
export const FileCode = icon("FileCode", nodes.FileCode[2] ?? []);
export const FileCode2 = icon("FileCode2", nodes.FileCode2[2] ?? []);
export const FileCog = icon("FileCog", nodes.FileCog[2] ?? []);
export const FileDiff = icon("FileDiff", nodes.FileDiff[2] ?? []);
export const FileImage = icon("FileImage", nodes.FileImage[2] ?? []);
export const FileJson = icon("FileJson", nodes.FileJson[2] ?? []);
export const FileMinus = icon("FileMinus", nodes.FileMinus[2] ?? []);
export const FilePen = icon("FilePen", nodes.FilePen[2] ?? []);
export const FilePlus = icon("FilePlus", nodes.FilePlus[2] ?? []);
export const FileSpreadsheet = icon(
  "FileSpreadsheet",
  nodes.FileSpreadsheet[2] ?? [],
);
export const FileText = icon("FileText", nodes.FileText[2] ?? []);
export const FileType = icon("FileType", nodes.FileType[2] ?? []);
export const Presentation = icon("Presentation", nodes.Presentation[2] ?? []);
export const FileUp = icon("FileUp", nodes.FileUp[2] ?? []);
export const FileVideo = icon("FileVideo", nodes.FileVideo[2] ?? []);
export const Flame = icon("Flame", nodes.Flame[2] ?? []);
export const FoldVertical = icon("FoldVertical", nodes.FoldVertical[2] ?? []);
export const Folder = icon("Folder", nodes.Folder[2] ?? []);
export const FolderOpen = icon("FolderOpen", nodes.FolderOpen[2] ?? []);
export const FolderPlus = icon("FolderPlus", nodes.FolderPlus[2] ?? []);
export const FolderSymlink = icon(
  "FolderSymlink",
  nodes.FolderSymlink[2] ?? [],
);
export const Ghost = icon("Ghost", nodes.Ghost[2] ?? []);
export const GripVertical = icon("GripVertical", nodes.GripVertical[2] ?? []);
export const Hash = icon("Hash", nodes.Hash[2] ?? []);
export const Image = icon("Image", nodes.Image[2] ?? []);
export const Import = icon("Import", nodes.Import[2] ?? []);
export const Info = icon("Info", nodes.Info[2] ?? []);
export const Keyboard = icon("Keyboard", nodes.Keyboard[2] ?? []);
export const Laptop = icon("Laptop", nodes.Laptop[2] ?? []);
export const Layers = icon("Layers", nodes.Layers[2] ?? []);
export const LayoutGrid = icon("LayoutGrid", nodes.LayoutGrid[2] ?? []);
export const Lightbulb = icon("Lightbulb", nodes.Lightbulb[2] ?? []);
export const Link2 = icon("Link2", nodes.Link2[2] ?? []);
export const ListChecks = icon("ListChecks", nodes.ListChecks[2] ?? []);
export const ListEnd = icon("ListEnd", nodes.ListEnd[2] ?? []);
export const LoaderCircle = icon("LoaderCircle", nodes.LoaderCircle[2] ?? []);
export const Lock = icon("Lock", nodes.Lock[2] ?? []);
export const LogIn = icon("LogIn", nodes.LogIn[2] ?? []);
export const LogOut = icon("LogOut", nodes.LogOut[2] ?? []);
export const MessageCircleQuestion = icon(
  "MessageCircleQuestion",
  nodes.MessageCircleQuestion[2] ?? [],
);
export const MessageSquare = icon(
  "MessageSquare",
  nodes.MessageSquare[2] ?? [],
);
export const MessageSquareQuote = icon(
  "MessageSquareQuote",
  nodes.MessageSquareQuote[2] ?? [],
);
export const MessageSquareText = icon(
  "MessageSquareText",
  nodes.MessageSquareText[2] ?? [],
);
export const MessageSquareWarning = icon(
  "MessageSquareWarning",
  nodes.MessageSquareWarning[2] ?? [],
);
export const Minus = icon("Minus", nodes.Minus[2] ?? []);
export const Monitor = icon("Monitor", nodes.Monitor[2] ?? []);
export const MoreHorizontal = icon("Ellipsis", nodes.MoreHorizontal[2] ?? []);
export const Network = icon("Network", nodes.Network[2] ?? []);
export const OctagonAlert = icon("OctagonAlert", nodes.OctagonAlert[2] ?? []);
export const Package = icon("Package", nodes.Package[2] ?? []);
export const Palette = icon("Palette", nodes.Palette[2] ?? []);
export const PanelLeft = icon("PanelLeft", nodes.PanelLeft[2] ?? []);
export const Paperclip = icon("Paperclip", nodes.Paperclip[2] ?? []);
export const Pencil = icon("Pencil", nodes.Pencil[2] ?? []);
export const PencilLine = icon("PencilLine", nodes.PencilLine[2] ?? []);
export const Pin = icon("Pin", nodes.Pin[2] ?? []);
export const PinOff = icon("PinOff", nodes.PinOff[2] ?? []);
export const Play = icon("Play", nodes.Play[2] ?? []);
export const Plug = icon("Plug", nodes.Plug[2] ?? []);
export const Plus = icon("Plus", nodes.Plus[2] ?? []);
export const Puzzle = icon("Puzzle", nodes.Puzzle[2] ?? []);
export const Quote = icon("Quote", nodes.Quote[2] ?? []);
export const RefreshCw = icon("RefreshCw", nodes.RefreshCw[2] ?? []);
export const Repeat = icon("Repeat", nodes.Repeat[2] ?? []);
export const Replace = icon("Replace", nodes.Replace[2] ?? []);
export const RotateCcw = icon("RotateCcw", nodes.RotateCcw[2] ?? []);
export const RotateCw = icon("RotateCw", nodes.RotateCw[2] ?? []);
export const Rows2 = icon("Rows2", nodes.Rows2[2] ?? []);
export const Search = icon("Search", nodes.Search[2] ?? []);
export const SendHorizontal = icon(
  "SendHorizontal",
  nodes.SendHorizontal[2] ?? [],
);
export const Settings = icon("Settings", nodes.Settings[2] ?? []);
export const Settings2 = icon("Settings2", nodes.Settings2[2] ?? []);
export const Shapes = icon("Shapes", nodes.Shapes[2] ?? []);
export const ShieldAlert = icon("ShieldAlert", nodes.ShieldAlert[2] ?? []);
export const SlidersHorizontal = icon(
  "SlidersHorizontal",
  nodes.SlidersHorizontal[2] ?? [],
);
export const Sparkles = icon("Sparkles", nodes.Sparkles[2] ?? []);
export const Split = icon("Split", nodes.Split[2] ?? []);
export const Square = icon("Square", nodes.Square[2] ?? []);
export const SquareFunction = icon(
  "SquareFunction",
  nodes.SquareFunction[2] ?? [],
);
export const SquarePen = icon("SquarePen", nodes.SquarePen[2] ?? []);
export const SquareSlash = icon("SquareSlash", nodes.SquareSlash[2] ?? []);
export const Tag = icon("Tag", nodes.Tag[2] ?? []);
export const Terminal = icon("Terminal", nodes.Terminal[2] ?? []);
export const Trash2 = icon("Trash2", nodes.Trash2[2] ?? []);
export const TriangleAlert = icon(
  "TriangleAlert",
  nodes.TriangleAlert[2] ?? [],
);
export const Type = icon("Type", nodes.Type[2] ?? []);
export const Variable = icon("Variable", nodes.Variable[2] ?? []);
export const X = icon("X", nodes.X[2] ?? []);
export const Zap = icon("Zap", nodes.Zap[2] ?? []);
