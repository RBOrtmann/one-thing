type Props = {
  readonly label: string;
  readonly isPlaying: boolean;
  /** A large one goes with a large waveform. */
  readonly isLarge?: boolean;
  readonly onClick: () => void;
};

export function PlayButton({ label, isPlaying, isLarge = false, onClick }: Props) {
  return (
    <span className="well">
      <button
        type="button"
        aria-label={`${isPlaying ? "Pause" : "Play"} ${label}`}
        onClick={onClick}
        className={`key !p-0 ${isLarge ? "size-[74px]" : "size-[46px]"}`}
      >
        <svg viewBox="0 0 14 16" aria-hidden="true" className={`fill-current ${isLarge ? "h-[22px]" : "h-4"}`}>
          <path d={isPlaying ? "M1 1h4v14H1zM9 1h4v14H9z" : "M2 1l11 7-11 7z"} />
        </svg>
      </button>
    </span>
  );
}
