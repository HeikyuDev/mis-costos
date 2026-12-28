import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

/** Drives the app by what a person sees or a screen reader says. */
export class App {
  constructor(readonly page: Page) {}

  /** Earlier screens stay mounted under the current one, hence the visible filter. */
  text(text: string | RegExp): Locator {
    return this.page.getByText(text, { exact: typeof text === 'string' }).filter({ visible: true });
  }
  button(name: string | RegExp): Locator {
    return this.page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
  }
  field(label: string): Locator {
    return this.page.getByTestId(label).filter({ visible: true }).last();
  }
  async tap(name: string | RegExp) {
    await this.button(name).click();
  }
  /** Waits for sheets and dialogs to finish moving: until then they hold the keyboard focus. */
  async settle() {
    await this.page.evaluate(async () => {
      // Two frames, so an animation caused by the last tap has already started.
      for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
      const ending = document.getAnimations().filter((entry) => entry.effect?.getComputedTiming().endTime !== Infinity);
      await Promise.all(ending.map((entry) => entry.finished.catch(() => undefined)));
    });
  }
  async type(label: string, text: string) {
    await expect(this.field(label)).toBeVisible();
    await this.settle();
    await this.field(label).fill('');
    await this.field(label).pressSequentially(text);
  }
  async sees(text: string | RegExp) {
    await expect(this.text(text).first()).toBeVisible();
  }
  async misses(text: string | RegExp) {
    await expect(this.text(text)).toHaveCount(0);
  }
  /** The arrow of the header. It runs the same action as Android's back button; the browser's own does not. */
  async back() {
    await this.page.getByRole('link', { name: /back$/i }).filter({ visible: true }).last().click();
  }
  /** Answers a dialog and waits until it is gone. */
  async answer(title: string | RegExp, button: string) {
    await this.sees(title);
    await this.tap(button);
    await this.misses(title);
    await this.settle();
  }
  async tab(name: string) {
    await this.page.getByRole('tab', { name }).click();
  }
  async start() {
    await this.page.goto('/');
    await expect(this.button('Crear receta')).toBeVisible({ timeout: 30_000 });
  }
  async startWithSample() {
    await this.start();
    await this.tap('Ver con datos de ejemplo');
    await expect(this.recipe('Tarta de limón')).toBeVisible();
  }
  recipe(name: string): Locator {
    return this.button(new RegExp(`^${name}\\. Precio`));
  }
  async order(pattern: RegExp): Promise<string[]> {
    const names = await this.page.getByRole('button', { name: pattern }).filter({ visible: true })
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? node.textContent ?? ''));
    return names.map((name) => name.split('.')[0]!);
  }
  async noSidewaysScroll() {
    const extra = await this.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, 'the page is wider than the screen').toBeLessThanOrEqual(0);
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await provide(new App(page));
    expect(errors, 'errors in the console').toEqual([]);
  },
});
