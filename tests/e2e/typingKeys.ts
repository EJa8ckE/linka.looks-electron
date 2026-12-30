import type { Page } from "@playwright/test";

/** Uses a rare action from the "Ещё" screen of the typing keyboard. */
export async function pickMore(page: Page, name: string) {
  await page.getByRole("button", { name: "Ещё", exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
}
