import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookMarked,
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Film,
  Flame,
  Gauge,
  Globe,
  Headphones,
  History,
  Home,
  Layers,
  Link2,
  List,
  Lock,
  MapPin,
  Maximize2,
  Menu,
  Mic,
  Minimize2,
  MonitorSpeaker,
  Moon,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  ScrollText,
  Search,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  Square,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Type,
  Volume2,
  X,
  type LucideIcon,
} from "lucide-react";
import { ICON_METRICS } from "../styles/tokens";

export type UiIconName =
  | "book"
  | "book-marked"
  | "scroll"
  | "bookmark"
  | "calendar"
  | "history"
  | "film"
  | "palette"
  | "settings"
  | "sliders"
  | "search"
  | "mic"
  | "headphones"
  | "gauge"
  | "bell"
  | "pin"
  | "globe"
  | "download"
  | "smartphone"
  | "lock"
  | "link"
  | "compass"
  | "layers"
  | "scale"
  | "volume"
  | "trash"
  | "pencil"
  | "type"
  | "maximize"
  | "minimize"
  | "play"
  | "pause"
  | "stop"
  | "plus"
  | "check"
  | "close"
  | "menu"
  | "list"
  | "star"
  | "home"
  | "sun"
  | "sunrise"
  | "sunset"
  | "moon"
  | "clock"
  | "flame"
  | "monitor-audio"
  | "refresh"
  | "undo"
  | "external"
  | "arrow-forward"
  | "arrow-back"
  | "chevron-forward"
  | "chevron-back"
  | "chevron-down"
  | "chevron-up";

const ICON_MAP: Record<UiIconName, LucideIcon> = {
  book: BookOpen,
  "book-marked": BookMarked,
  scroll: ScrollText,
  bookmark: Bookmark,
  calendar: Calendar,
  history: History,
  film: Film,
  palette: Palette,
  settings: Settings2,
  sliders: SlidersHorizontal,
  search: Search,
  mic: Mic,
  headphones: Headphones,
  gauge: Gauge,
  bell: Bell,
  pin: MapPin,
  globe: Globe,
  download: Download,
  smartphone: Smartphone,
  lock: Lock,
  link: Link2,
  compass: Compass,
  layers: Layers,
  scale: Scale,
  volume: Volume2,
  trash: Trash2,
  pencil: Pencil,
  type: Type,
  maximize: Maximize2,
  minimize: Minimize2,
  play: Play,
  pause: Pause,
  stop: Square,
  plus: Plus,
  check: Check,
  close: X,
  menu: Menu,
  list: List,
  star: Star,
  home: Home,
  sun: Sun,
  sunrise: Sunrise,
  sunset: Sunset,
  moon: Moon,
  clock: Clock,
  flame: Flame,
  "monitor-audio": MonitorSpeaker,
  refresh: RefreshCw,
  undo: RotateCcw,
  external: ExternalLink,
  "arrow-forward": ArrowRight,
  "arrow-back": ArrowLeft,
  "chevron-forward": ChevronRight,
  "chevron-back": ChevronLeft,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
};

/**
 * Directional icons mirror automatically in `[dir="rtl"]` via `.qt-icon-dir`
 * (e.g. back arrow points right in Arabic, forward arrow points left).
 * Media controls, clocks, search lenses, and checkmarks NEVER mirror.
 */
const DIRECTIONAL_ICONS = new Set<UiIconName>([
  "arrow-forward",
  "arrow-back",
  "chevron-forward",
  "chevron-back",
]);

export interface UiIconProps {
  name: UiIconName;
  size?: number;
  strokeWidth?: number;
  filled?: boolean;
  box?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const UiIcon: React.FC<UiIconProps> = React.memo(
  ({
    name,
    size = ICON_METRICS.sm,
    strokeWidth = ICON_METRICS.strokeWidth,
    filled = false,
    box = false,
    className = "",
    style,
  }) => {
    const Comp = ICON_MAP[name];
    const isDir = DIRECTIONAL_ICONS.has(name);
    const dirClass = isDir ? "qt-icon-dir" : "";
    const iconNode = (
      <Comp
        size={size}
        strokeWidth={strokeWidth}
        fill={filled ? "currentColor" : "none"}
        aria-hidden="true"
        className={`${dirClass} ${!box ? className : ""}`.trim()}
        style={!box ? { flexShrink: 0, ...style } : { flexShrink: 0 }}
      />
    );

    if (!box) return iconNode;

    return (
      <span
        aria-hidden="true"
        className={`qt-icon-box ${className}`.trim()}
        style={style}
      >
        {iconNode}
      </span>
    );
  }
);
