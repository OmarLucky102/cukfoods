import { notFound } from "next/navigation";

// This page always ends in notFound(), so there is no navigation to validate.
export const instant = false;

// Sends unknown URLs to the localized not-found page inside the site layout.
export default function UnknownPage() {
  notFound();
}
