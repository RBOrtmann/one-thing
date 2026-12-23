type Props = {
  readonly label: string;
  readonly isPlaying: boolean;
  readonly look: "outline" | "solid";
  readonly onClick: () => void;
};

export function PlayButton({ label, isPlaying, look, onClick }: Props) {
  return (
    <button
      type="button"
      aria-label={`${isPlaying ? "Pause" : "Play"} ${label}`}
      onClick={onClick}
      className={`grid size-11 flex-none place-items-center rounded-full ${
        look === "solid" ? "bg-ink text-chassis" : "border border-edge hover:border-ink"
      }`}
    >
      <svg width="14" height="16" aria-hidden="true" className="fill-current">
        <path d={isPlaying ? "M1 1h4v14H1zM9 1h4v14H9z" : "M2 1l11 7-11 7z"} />
      </svg>
    </button>
  );
}
