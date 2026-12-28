import { expect, test } from "vitest";
import { addDays, daysBetween, hourAt, parseDeviceAddress, parseLocalDate } from "../src/index.ts";
import { must, zone } from "./build.ts";

const day = (text: string) => must(parseLocalDate(text));

test("days are counted on the calendar, whatever the clocks do", () => {
  expect(addDays(day("2027-03-10"), 7)).toBe("2027-03-17"); // Clocks change on March 14.
  expect(addDays(day("2027-12-28"), 14)).toBe("2028-01-11");
  expect(daysBetween(day("2027-03-10"), day("2027-03-17"))).toBe(7);
  expect(daysBetween(day("2027-03-17"), day("2027-03-10"))).toBe(-7);
});

test("the hour follows the time zone and its summer time", () => {
  const newYork = zone("America/New_York");
  expect(hourAt(new Date("2027-03-13T23:00:00Z"), newYork)).toBe(18);
  expect(hourAt(new Date("2027-03-14T22:00:00Z"), newYork)).toBe(18);
  expect(hourAt(new Date("2027-01-05T05:00:00Z"), newYork)).toBe(0);
});

test("only the browsers' own push services are accepted", () => {
  const accepts = (address: string) => parseDeviceAddress(address).ok;
  expect(accepts("https://web.push.apple.com/QGx-1_a")).toBe(true);
  expect(accepts("https://fcm.googleapis.com/fcm/send/abc:def")).toBe(true);
  expect(accepts("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
  expect(accepts("https://wns2-by3p.notify.windows.com/w/?token=abc")).toBe(true);
  for (const address of [
    "http://web.push.apple.com/a", "https://example.com/a", "https://web.push.apple.com.example.com/a", "https://evilpush.apple.com/a",
    "https://web.push.apple.com@example.com/a", "https://web.push.apple.com:8443/a", "https://example.com/https://web.push.apple.com/a", "",
    `https://web.push.apple.com/${"a".repeat(2000)}`,
  ]) expect(accepts(address), address).toBe(false);
});
