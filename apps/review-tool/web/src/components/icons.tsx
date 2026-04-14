import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const BaseIcon = ({ children, ...props }: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.7"
    viewBox="0 0 20 20"
    {...props}
  >
    {children}
  </svg>
);

export const ReviewIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <path d="M4.5 2.75H12.5C13.3284 2.75 14 3.42157 14 4.25V15.75C14 16.5784 13.3284 17.25 12.5 17.25H4.5C3.67157 17.25 3 16.5784 3 15.75V4.25C3 3.42157 3.67157 2.75 4.5 2.75Z" />
    <path d="M6.25 6.25H10.75" />
    <path d="M6.25 9H10.75" />
    <path d="M6.25 11.75H8.75" />
    <circle cx="14.25" cy="13.75" r="2.5" />
    <path d="M16.05 15.55L17.5 17" />
  </BaseIcon>
);

export const CheckIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <circle cx="10" cy="10" r="7" />
    <path d="M6.8 10.3L9.05 12.55L13.4 8.2" />
  </BaseIcon>
);

export const PendingIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 6.6V10.15" />
    <path d="M10 13.4H10.01" />
  </BaseIcon>
);

export const SparkIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <path d="M10 3.25L11.85 8.15L16.75 10L11.85 11.85L10 16.75L8.15 11.85L3.25 10L8.15 8.15L10 3.25Z" />
  </BaseIcon>
);

export const KeyboardIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <rect x="2.75" y="5" width="14.5" height="10" rx="1.75" />
    <path d="M5.7 8.2H5.71" />
    <path d="M8.45 8.2H8.46" />
    <path d="M11.2 8.2H11.21" />
    <path d="M13.95 8.2H13.96" />
    <path d="M5.7 11H11.25" />
    <path d="M13.9 11H13.91" />
  </BaseIcon>
);

export const CopyIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <rect x="6.75" y="4.5" width="8.75" height="10.25" rx="1.25" />
    <path d="M4.5 12.5H4.25C3.55964 12.5 3 11.9404 3 11.25V5.75C3 5.05964 3.55964 4.5 4.25 4.5H9.25" />
  </BaseIcon>
);

export const ZoomInIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <circle cx="8.75" cy="8.75" r="4.5" />
    <path d="M8.75 6.7V10.8" />
    <path d="M6.7 8.75H10.8" />
    <path d="M12.2 12.2L16.75 16.75" />
  </BaseIcon>
);

export const ZoomOutIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <circle cx="8.75" cy="8.75" r="4.5" />
    <path d="M6.7 8.75H10.8" />
    <path d="M12.2 12.2L16.75 16.75" />
  </BaseIcon>
);

export const FitHeightIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <rect x="5.25" y="3.5" width="9.5" height="13" rx="1.25" />
    <path d="M10 2.5V5" />
    <path d="M10 15V17.5" />
    <path d="M8.6 4L10 2.5L11.4 4" />
    <path d="M8.6 16L10 17.5L11.4 16" />
  </BaseIcon>
);

export const FitWidthIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <rect x="3.5" y="5.25" width="13" height="9.5" rx="1.25" />
    <path d="M2.5 10H5" />
    <path d="M15 10H17.5" />
    <path d="M4 8.6L2.5 10L4 11.4" />
    <path d="M16 8.6L17.5 10L16 11.4" />
  </BaseIcon>
);

export const ChevronLeftIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <path d="M12.5 4.5L7 10L12.5 15.5" />
  </BaseIcon>
);

export const ChevronRightIcon = (props: IconProps) => (
  <BaseIcon {...props}>
    <path d="M7.5 4.5L13 10L7.5 15.5" />
  </BaseIcon>
);

export const StatusIcon = ({
  status,
  ...props
}: IconProps & {
  status: string;
}) => {
  if (status === "unverified") {
    return <PendingIcon {...props} />;
  }

  if (status.startsWith("llm_")) {
    return <SparkIcon {...props} />;
  }

  return <CheckIcon {...props} />;
};
