import { parseChartSourcesLine } from './ayahChartSources';

describe('parseChartSourcesLine', () => {
  it('reads cited chart labels from a sources event', () => {
    expect(
      parseChartSourcesLine(
        'data: {"type":"sources","ids":["allergy:1"],"sources":["Allergy: sulfa"]}',
      ),
    ).toEqual(['Allergy: sulfa']);
  });

  it('ignores other stream events', () => {
    expect(parseChartSourcesLine('data: {"type":"text-delta","payload":{"text":"hi"}}')).toBeNull();
  });
});
