import { describe, expect, it } from 'vitest';
import { animateCheckbox, changeSlider, clickCheckbox, defaultSettings, newSetup, setupObjectAt, sliderValue, unwireSetup } from './setup-screen';

const texty = new Map([[174, 'Zpět']]);

describe('setup screen', () => {
  it('defines the controls of new_setup', () => {
    const s = defaultSettings();
    const screen = newSetup(s, texty);
    expect(screen.objects.map((o) => o.id)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 200, 210, 220, 230, 240, 250, 300]);
    expect(screen.objects.find((o) => o.id === 40)).toMatchObject({ x: 410, y: 107, value: 1 });
    expect(screen.objects.find((o) => o.id === 120)?.value).toBe(1);
    expect(screen.objects.find((o) => o.id === 250)).toMatchObject({ value: 0, range: 24 });
    expect(screen.okText).toBe('Zpět');
    expect(screen.labels[0]).toMatchObject({ x: 75, y: 291 });
  });

  it('animates checkboxes towards their state two steps at a time', () => {
    const screen = newSetup(defaultSettings(), texty);
    let n = 0;
    while (animateCheckbox(screen, 10, 130, 10)) n++;
    expect(n).toBe(6);
    expect(screen.objects.find((o) => o.id === 40)?.value).toBe(13);
    clickCheckbox(screen, screen.objects.find((o) => o.id === 120)!, defaultSettings());
    animateCheckbox(screen, 10, 130, 10);
    expect(screen.objects.find((o) => o.id === 120)?.value).toBe(10);
  });

  it('keeps the walk and turn speeds exclusive', () => {
    const s = defaultSettings();
    const screen = newSetup(s, texty);
    clickCheckbox(screen, screen.objects.find((o) => o.id === 50)!, s);
    expect(s.zoomSpeed).toBe(2);
    expect([30, 40, 50].map((id) => screen.objects.find((o) => o.id === id)!.value & 1)).toEqual([0, 0, 1]);
    clickCheckbox(screen, screen.objects.find((o) => o.id === 50)!, s);
    expect(screen.objects.find((o) => o.id === 50)!.value & 1).toBe(1);
    clickCheckbox(screen, screen.objects.find((o) => o.id === 60)!, s);
    expect(s.turnSpeed).toBe(0);
  });

  it('maps slider positions like skeldal_soupak_event', () => {
    const s = defaultSettings();
    const screen = newSetup(s, texty);
    const music = screen.objects.find((o) => o.id === 210)!;
    expect(sliderValue(music, music.y, 10)).toBe(127);
    expect(sliderValue(music, music.y + 200, 10)).toBe(0);
    expect(sliderValue(music, music.y + 100, 10)).toBe(63);
    music.value = 100;
    changeSlider(music, s);
    expect(s.music).toBe(100);
    const speed = screen.objects.find((o) => o.id === 250)!;
    speed.value = 5;
    changeSlider(speed, s);
    expect(s.timerspeed).toBe(20);
  });

  it('applies the flags on close and hit-tests controls', () => {
    const s = defaultSettings();
    const screen = newSetup(s, texty);
    clickCheckbox(screen, screen.objects.find((o) => o.id === 110)!, s);
    unwireSetup(screen, s);
    expect(s.autoattack).toBe(true);
    expect(setupObjectAt(screen, 415, 200)?.id).toBe(90);
    expect(setupObjectAt(screen, 5, 5)).toBeNull();
  });
});
