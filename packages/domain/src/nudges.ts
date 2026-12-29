import { daysBetween, hourAt, localDateAt } from "./calendar.ts";
import type { Brand, OwnerId, RestId } from "./ids.ts";
import { restOverviews } from "./rest.ts";
import { fail, ok, type Result } from "./result.ts";
import { update, type Dependencies } from "./this-week.ts";

/** Where a browser's own push service takes messages for one device. It was checked to be one of those services. */
export type DeviceAddress = Brand<string, "DeviceAddress">;

/** A device that agreed to show notifications, with the keys that only it can read messages with. */
export type Device = {
  readonly ownerId: OwnerId;
  readonly address: DeviceAddress;
  readonly publicKey: string;
  readonly secret: string;
};

/** A message to show. Pressing it opens the song that has rested, or this week when it isn't about one. */
export type Nudge = {
  readonly rest: RestId | null;
  readonly title: string;
  readonly body: string;
  /** How long a device that is off or asleep may still get it. After that it would be out of date. */
  readonly hours: number;
};

/** Shows a message on one device. */
export interface Notifier {
  /** "gone" means that the device will never take another one. "failed" is worth another try. */
  send(device: Device, nudge: Nudge): Promise<"sent" | "gone" | "failed">;
}

/** Apple, Google, Mozilla and Microsoft run these. The app sends to nothing else, whatever a browser says. */
const pushServices = /^https:\/\/(?:[a-z0-9-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\/[^\s#]+$/;

export function parseDeviceAddress(input: string): Result<DeviceAddress, { readonly code: "invalid_address" }> {
  if (input.length > 2000 || !pushServices.test(input)) return fail({ code: "invalid_address" });
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the only place a DeviceAddress is made, after the check above
  return ok(input as DeviceAddress);
}

/** Remembers a device. Telling it twice changes nothing. */
export function addDevice(
  deps: Dependencies,
  owner: OwnerId,
  device: Omit<Device, "ownerId">,
): Promise<Result<null, { readonly code: "changed_elsewhere" }>> {
  return update<null, never>(deps, owner, ({ devices }) => {
    const known = devices.find((each) => each.address === device.address);
    const isSame = known?.publicKey === device.publicKey && known.secret === device.secret;
    return ok({ value: null, changes: isSame ? null : { device: { ...device, ownerId: owner } } });
  });
}

/** The hours in which a nudge may arrive, in my time zone. What fails is tried again within them, and never at night. */
const firstHour = 18;
const lastHour = 21;

export function isNudgeTime(deps: Dependencies): boolean {
  const hour = hourAt(deps.clock.now(), deps.timeZone);
  return hour >= firstHour && hour <= lastHour;
}

/**
 * Says which rested songs are ready, on the evening they are due. It is called every hour, so it settles by
 * itself when the clocks change. Each song is announced once, or later if no device could be reached.
 */
export async function sendNudges(deps: Dependencies & { readonly notifier: Notifier }, owner: OwnerId): Promise<void> {
  if (!isNudgeTime(deps)) return;
  const records = await deps.repository.read(owner);
  const today = localDateAt(deps.clock.now(), deps.timeZone);
  const due = restOverviews(records, today).filter((each) => each.isReady && !each.rest.nudged);
  if (due.length === 0 || records.devices.length === 0) return;

  const results = await Promise.all(
    due.flatMap(({ rest, title }) =>
      records.devices.map(async (device) => {
        const days = daysBetween(rest.setDownOn, today);
        const nudge = {
          rest: rest.id, title: `${title} is ready`, body: `You set this down ${daysAgo(days)}. Your ears are fresh, go have a listen.`, hours: 24,
        };
        return { rest, device, outcome: await deps.notifier.send(device, nudge) };
      }),
    ),
  );
  const told = results.filter((each) => each.outcome === "sent").map((each) => each.rest);
  const gone = new Set(results.filter((each) => each.outcome === "gone").map((each) => each.device.address));
  if (told.length === 0 && gone.size === 0) return;
  const saved = await update<null, never>(deps, owner, ({ rests }) => {
    // One that was picked up or got more rest in the meantime is left as it is now.
    const nudged = rests.filter((each) => told.some((one) => one.id === each.id && one.backOn === each.backOn));
    return ok({ value: null, changes: { rests: nudged.map((each) => ({ ...each, nudged: true })), goneDevices: [...gone] } });
  });
  if (!saved.ok) throw new Error("Couldn't save which songs were announced");
}

function daysAgo(days: number): string {
  if (days % 7 !== 0) return `${days} days ago`;
  return days === 7 ? "a week ago" : `${days / 7} weeks ago`;
}
