import { describe, expect, it } from 'vitest';
import { weatherMood } from './weatherMood';

describe('weatherMood', () => {
  it('reads the forecast code', () => {
    expect(weatherMood({ weather_code: 0 }).mood).toBe('sun');
    expect(weatherMood({ weather_code: 2 }).mood).toBe('partly');
    expect(weatherMood({ weather_code: 3 }).mood).toBe('cloud');
    expect(weatherMood({ weather_code: 45 }).mood).toBe('cloud');
    expect(weatherMood({ weather_code: 53 }).mood).toBe('rain');
    expect(weatherMood({ weather_code: 81 }).mood).toBe('rain');
    expect(weatherMood({ weather_code: 95 }).className).toBe('wx-storm');
  });

  it('reads the Thai condition when the history has no code', () => {
    expect(weatherMood({ condition: 'ท้องฟ้าแจ่มใส' }).mood).toBe('sun');
    expect(weatherMood({ condition: 'ท้องฟ้าโปร่งเป็นส่วนใหญ่' }).mood).toBe('partly');
    expect(weatherMood({ condition: 'มีหมอกจัด' }).mood).toBe('cloud');
    expect(weatherMood({ condition: 'ฝนตกปรอยๆ เล็กน้อย' }).mood).toBe('rain');
    expect(weatherMood({ condition: 'พายุฝนฟ้าคะนอง' }).mood).toBe('storm');
  });

  it('treats a cloudy day with real rain as rain, and nothing as no mood', () => {
    expect(weatherMood({ condition: 'มีเมฆมาก', rainfall: 4.2 }).mood).toBe('rain');
    expect(weatherMood(undefined).mood).toBeNull();
  });
});
