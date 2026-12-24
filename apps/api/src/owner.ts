import { OwnerIdText } from "@one-thing/adapters";

/** The app has one user, with the same ID on a computer and online, so data can move between them. */
export const onlyOwner = OwnerIdText.parse("me");
