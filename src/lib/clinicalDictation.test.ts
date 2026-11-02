import { appendDictation, cleanTidyOutput, tidyRequestMessage } from './clinicalDictation';

describe('appendDictation', () => {
  it('fills an empty field', () => {
    expect(appendDictation('', '  BP 150 over 95 today ')).toBe('BP 150 over 95 today');
  });

  it('adds dictation on a new line after existing text', () => {
    expect(appendDictation('Headache for 3 days.  \n', 'No visual changes.')).toBe(
      'Headache for 3 days.\nNo visual changes.',
    );
  });

  it('ignores empty transcripts', () => {
    expect(appendDictation('Keep this', '   ')).toBe('Keep this');
  });
});

describe('tidyRequestMessage', () => {
  it('tells the agent which mode to use', () => {
    expect(tidyRequestMessage(' amlodipine 5 daily ', 'prescription')).toBe(
      'MODE: PRESCRIPTION\namlodipine 5 daily',
    );
    expect(tidyRequestMessage('pt well', 'note')).toBe('MODE: NOTE\npt well');
  });
});

describe('cleanTidyOutput', () => {
  it('removes markdown and em dashes but keeps lines', () => {
    expect(cleanTidyOutput('## Plan\n**Amlodipine** 5 mg — daily\n* review in 4 weeks\n\n\n')).toBe(
      'Plan\nAmlodipine 5 mg, daily\n- review in 4 weeks',
    );
  });
});
