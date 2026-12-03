type Pose = "oi" | "festa";

export function PapoPose({ pose, className }: Readonly<{ pose: Pose; className: string }>) {
  return (
    <img
      src={`/mascot/papo-${pose}.svg`}
      alt=""
      width={240}
      height={240}
      draggable={false}
      className={className}
    />
  );
}
