import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <Image
      src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/logo.svg`}
      alt="Giga Studio"
      width={685}
      height={78}
      className={className}
      priority
    />
  );
}
