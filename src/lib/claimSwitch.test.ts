import { switchStatusLabel } from './claimSwitch';

describe('switchStatusLabel', () => {
  it('names the three connection states', () => {
    expect(switchStatusLabel('connected')).toBe('Connected');
    expect(switchStatusLabel('failed')).toBe('Failed');
    expect(switchStatusLabel('not_connected')).toBe('Not connected');
    expect(switchStatusLabel('')).toBe('Not connected');
  });
});
