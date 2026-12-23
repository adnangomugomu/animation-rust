"use client";

import { addCollection, Icon } from "@iconify/react/offline";
import lucideSubset from "@/lib/iconify-lucide-subset.json";

addCollection(lucideSubset as Parameters<typeof addCollection>[0]);

export default function StageIcon({
  icon,
  className,
}: {
  icon: string;
  className?: string;
}) {
  return <Icon icon={icon} className={className} aria-hidden="true" />;
}
