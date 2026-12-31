import { Briefcase, Cpu, Drama, Hammer, Mic, Music, Sparkles, Trophy, type LucideIcon } from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  technology: Cpu,
  music: Music,
  sports: Trophy,
  workshops: Hammer,
  comedy: Mic,
  cultural: Drama,
  business: Briefcase,
}

export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const Icon = ICONS[category.toLowerCase()] ?? Sparkles
  return <Icon className={className} aria-hidden="true" />
}
