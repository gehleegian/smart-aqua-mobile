import { describeWaterTrend, summarizeWaterTrend } from '@/utils/waterTrends';

describe('descriptive water trends', () => {
  it('describes a return to the starting value without claiming sustained recovery', () => {
    const trend = summarizeWaterTrend([150, 300, 150].map((value, at) => ({ at, value, valid: true })));
    expect(trend.pattern).toBe('varied');
    expect(describeWaterTrend(trend, 'ppm')).toContain('Earlier high: 300 ppm');
    expect(describeWaterTrend(trend, 'ppm')).not.toMatch(/normal|recovered|equipment fault|clean now/i);
  });
  it('does not interpret invalid data as a water trend', () => {
    expect(summarizeWaterTrend([{ at: 1, value: 300, valid: false }]).samples).toBe(0);
  });
  it('supports reports created before descriptive trends existed', () => {
    expect(describeWaterTrend(undefined)).toContain('Generate a new report');
  });
});
