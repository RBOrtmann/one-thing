import type { Clock } from "@one-thing/domain";

export const systemClock: Clock = { now: () => new Date() };

/** A clock that tests set by hand. */
export class FakeClock implements Clock {
  #now: Date;

  constructor(now: string) {
    this.#now = new Date(now);
  }

  now(): Date {
    return new Date(this.#now);
  }

  set(now: string): void {
    this.#now = new Date(now);
  }
}
