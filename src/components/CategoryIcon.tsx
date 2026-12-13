"use client";

import {
  ArrowLeftRight,
  Baby,
  Briefcase,
  Building2,
  Clock,
  Droplets,
  Ellipsis,
  Eye,
  Fuel,
  Gift,
  Hand,
  HeartPulse,
  Home,
  Megaphone,
  Plug,
  Receipt,
  ScrollText,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Users,
  Utensils,
  Wifi,
  Wrench,
  Zap,
  type LucideProps,
} from "lucide-react";

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  store: Store,
  briefcase: Briefcase,
  sparkles: Sparkles,
  utensils: Utensils,
  baby: Baby,
  clock: Clock,
  fuel: Fuel,
  "shopping-bag": ShoppingBag,
  "heart-pulse": HeartPulse,
  gift: Gift,
  ellipsis: Ellipsis,
  zap: Zap,
  "scroll-text": ScrollText,
  shirt: Shirt,
  wifi: Wifi,
  home: Home,
  "building-2": Building2,
  users: Users,
  plug: Plug,
  hand: Hand,
  eye: Eye,
  droplets: Droplets,
  megaphone: Megaphone,
  wrench: Wrench,
  receipt: Receipt,
  "arrow-left-right": ArrowLeftRight,
  tag: Tag,
};

export const AVAILABLE_ICON_OPTIONS = Object.keys(ICON_MAP);

export function CategoryIcon({
  name,
  className = "h-5 w-5",
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon className={className} />;
}
