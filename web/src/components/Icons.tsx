import { useId, useState } from "react";
import { Package } from "lucide-react";
import { getBundleAvatarInfo, getPlayStoreIconUrl } from "../lib/icons";

function MorpheLogo({ className = "h-7 w-7" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 512 512"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="83"
          y1="216"
          x2="429"
          y2="216"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#1E5AA8" />
          <stop offset="1" stopColor="#00AFAE" />
        </linearGradient>
      </defs>
      <path
        d="M146,6 h220 c78,0 140,62 140,140 v220 c0,78 -62,140 -140,140 H146 C68,506 6,444 6,366 V146 C6,68 68,6 146,6 Z"
        fill="#eeeeee"
      />
      <path
        d="M123,140 c-21,0 -39,17 -40,38 v192 c1,21 19,38 40,38 21,0 39,-17 40,-38 V178 c-1,-21 -19,-38 -40,-38 z"
        fill="#1E5AA8"
      />
      <path
        d="M349,285 v85 c1,21 19,38 40,38 21,0 39,-17 40,-38 V182 c-11,-14 -74,63 -80,103 z"
        fill="#00AFAE"
      />
      <path
        d="M127,108 c-34,0 -44,25 -44,40 v54 c30,-33 75,27 80,33 28,32 44,87 93,89 48,-2 67,-56 93,-89 0,0 45,-74 80,-80 0,-28 -11,-47 -44,-47 -34,0 -58,50 -75,72 -17,22 -25,46 -54,46 -29,0 -38,-25 -54,-46 -17,-22 -41,-72 -75,-72 z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

interface AppIconProps {
  packageName?: string;
  appName?: string;
  size?: "sm" | "md" | "lg";
}

const failedIconUrls = new Set<string>();

const SIZE_CLASSES = {
  sm: "h-6 w-6 rounded-md text-[10px]",
  md: "h-9 w-9 rounded-lg text-xs",
  lg: "h-11 w-11 rounded-xl text-sm",
};

const SIZE_PX = {
  sm: 24,
  md: 36,
  lg: 44,
};

export function AppIcon({ packageName, appName, size = "md" }: AppIconProps) {
  const url = getPlayStoreIconUrl(packageName);
  const [failedUrl, setFailedUrl] = useState<string | null>(() =>
    url && failedIconUrls.has(url) ? url : null,
  );
  const showImg = url && failedUrl !== url && !failedIconUrls.has(url);

  if (showImg) {
    return (
      <img
        src={url}
        alt=""
        width={SIZE_PX[size]}
        height={SIZE_PX[size]}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          failedIconUrls.add(url);
          setFailedUrl(url);
        }}
        className={`${SIZE_CLASSES[size]} shrink-0 bg-(--bg-elevated) object-cover ring-1 ring-(--border-subtle)`}
      />
    );
  }

  const initial = (appName || packageName || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center bg-(--bg-surface) font-semibold text-(--text-tertiary) ring-1 ring-(--border-subtle)`}
      aria-hidden="true"
    >
      {initial || <Package className="size-4" />}
    </span>
  );
}

interface BundleIconProps {
  sourceUrl?: string;
  name?: string;
  className?: string;
}

function BundleIconImage({
  sourceUrl,
  name,
  className,
}: {
  sourceUrl?: string;
  name?: string;
  className: string;
}) {
  const info = getBundleAvatarInfo(sourceUrl);
  const [stage, setStage] = useState<"primary" | "fallback" | "none">(() => {
    if (info.primaryUrl && !failedIconUrls.has(info.primaryUrl)) {
      return "primary";
    }
    if (info.fallbackUrl && !failedIconUrls.has(info.fallbackUrl)) {
      return "fallback";
    }
    return "none";
  });

  if (info.isMorpheOfficial) {
    return <MorpheLogo className={`${className} shrink-0 rounded-lg`} />;
  }

  const activeUrl =
    stage === "primary" ? info.primaryUrl : stage === "fallback" ? info.fallbackUrl : null;

  if (activeUrl) {
    return (
      <img
        src={activeUrl}
        alt=""
        width={36}
        height={36}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          failedIconUrls.add(activeUrl);
          if (stage === "primary" && info.fallbackUrl && !failedIconUrls.has(info.fallbackUrl)) {
            setStage("fallback");
          } else {
            setStage("none");
          }
        }}
        className={`${className} shrink-0 rounded-lg bg-(--bg-elevated) object-cover ring-1 ring-(--border-subtle)`}
      />
    );
  }

  const initial = (name || sourceUrl || "P").trim().charAt(0).toUpperCase();
  return (
    <span
      className={`${className} inline-flex shrink-0 items-center justify-center rounded-lg bg-(--bg-surface) text-sm font-semibold text-(--brand-teal-ink) ring-1 ring-(--border-subtle)`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export function BundleIcon({ sourceUrl, name, className = "h-9 w-9" }: BundleIconProps) {
  return (
    <BundleIconImage
      key={sourceUrl ?? ""}
      sourceUrl={sourceUrl}
      name={name}
      className={className}
    />
  );
}
