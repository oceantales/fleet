const FRAMES = ['|', '/', '-', '\\'];

export class Spinner {
  constructor(text) {
    this.text = text;
    this.frameIndex = 0;
    this.interval = null;
    this.active = false;
    this.isTTY = Boolean(process.stdout.isTTY);
  }

  start() {
    if (!this.isTTY) {
      console.log(this.text);
      return;
    }
    this.active = true;
    process.stdout.write(`${this.text} ${FRAMES[this.frameIndex]}`);
    this.interval = setInterval(() => {
      this.frameIndex = (this.frameIndex + 1) % FRAMES.length;
      process.stdout.write(`\r${this.text} ${FRAMES[this.frameIndex]}`);
    }, 120);
  }

  stop(finalText = null) {
    if (!this.isTTY) {
      if (finalText) {
        console.log(finalText);
      }
      return;
    }
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    if (this.active) {
      process.stdout.write('\r');
      if (finalText) {
        process.stdout.write(`${finalText}\n`);
      } else {
        process.stdout.write(' \r');
      }
      this.active = false;
    }
  }
}
