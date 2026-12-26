import { Package, SlidersHorizontal, Smartphone } from "lucide-react";
import type { ComponentType } from "react";
import type { TabId } from "./Header";

const MOBILE_TABS: ReadonlyArray<{
  id: TabId;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}> = [
  { id: "apps", label: "Apps", Icon: Smartphone },
  { id: "sources", label: "Sources", Icon: Package },
  { id: "global", label: "Settings", Icon: SlidersHorizontal },
];

interface MobileBottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onPrefetchTab: (tab: TabId) => void;
}

export function MobileBottomNav({ activeTab, onSelectTab, onPrefetchTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-(--border-subtle) bg-(--bg-glass) pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-3">
        {MOBILE_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onPointerEnter={() => onPrefetchTab(id)}
              onPointerDown={() => onPrefetchTab(id)}
              onFocus={() => onPrefetchTab(id)}
              onClick={() => onSelectTab(id)}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-medium transition ${
                isActive
                  ? "text-(--brand-teal-ink)"
                  : "text-(--text-secondary) hover:text-(--text-primary)"
              }`}
            >
              <span
                className={`inline-flex h-6 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? "bg-(--brand-teal)/15" : ""
                }`}
              >
                <Icon className="size-4" />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
