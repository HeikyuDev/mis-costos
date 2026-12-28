/** Ignores calls that arrive while the previous one is still running, such as a double tap. */
export class OneAtATime {
  private running = false;

  async run(work: () => Promise<void>): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await work();
    } finally {
      this.running = false;
    }
  }
}
