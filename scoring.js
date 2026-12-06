export class BowlingScore {
  frames = [[]];
  complete = false;
  remaining = 10;

  get current() {
    return this.frames.length;
  }

  record(pins) {
    if (this.complete || !Number.isInteger(pins) || pins < 0 || pins > this.remaining) {
      throw new RangeError('Invalid pin count');
    }
    const rolls = this.frames.at(-1);
    const available = this.remaining;
    rolls.push(pins);

    if (this.current < 10) {
      if (pins === 10 || rolls.length === 2) {
        this.frames.push([]);
        this.remaining = 10;
        return { reset: true, frameEnded: true };
      }
    } else {
      if (rolls.length === 3 || (rolls.length === 2 && rolls[0] + rolls[1] < 10)) {
        this.complete = true;
        return { reset: false, frameEnded: true };
      }
      if (pins === available) {
        this.remaining = 10;
        return { reset: true, frameEnded: false };
      }
    }

    this.remaining -= pins;
    return { reset: false, frameEnded: false };
  }

  totals() {
    let total = 0;
    return this.frames.map((rolls, index) => {
      const [first, second] = rolls;
      if (first === undefined) return null;
      if (index === 9 && !this.complete) return null;
      const next = this.frames.slice(index + 1).flat();
      if (index === 9) total += rolls.reduce((sum, pins) => sum + pins, 0);
      else if (first === 10) {
        if (next.length < 2) return null;
        total += 10 + next[0] + next[1];
      } else if (second === undefined) return null;
      else if (first + second === 10) {
        if (!next.length) return null;
        total += 10 + next[0];
      } else total += first + second;
      return total;
    });
  }

  marks(index) {
    const rolls = this.frames[index] || [];
    return rolls.map((pins, roll) => {
      const sharesRack = roll === 1 ? rolls[0] !== 10 :
        roll === 2 && rolls[0] === 10 && rolls[1] !== 10;
      if (sharesRack && pins + rolls[roll - 1] === 10) return '/';
      if (pins === 10) return 'X';
      return pins ? String(pins) : '–';
    });
  }
}
