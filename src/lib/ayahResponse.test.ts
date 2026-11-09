import { parseAyahResponseLine, readAyahResponse } from './ayahResponse';
import { parseCompanionStreamLine } from './companionStreamParse';

const CARD_LINE =
  'data: {"type":"ayah-response","response":{"status":"needs_confirmation","title":"Bookings to confirm",' +
  '"lead":"3 requests wait on you.","metrics":[{"label":"To confirm","value":"3","hint":null,"tone":"warning"}],' +
  '"findings":[],"table":null,"checks":[],"limitations":[],' +
  '"nextAction":{"question":"Confirm them?","options":[{"label":"Confirm all","prompt":"Draft confirmations for all 3."}],"submitLabel":null}}}';

describe('ayah-response events', () => {
  it('reads a card from a stream line', () => {
    const card = parseAyahResponseLine(CARD_LINE);
    expect(card?.title).toBe('Bookings to confirm');
    expect(card?.metrics[0].value).toBe('3');
    expect(card?.nextAction?.options[0].prompt).toBe('Draft confirmations for all 3.');
    expect(card?.findings).toEqual([]);
  });

  it('never shows the card JSON as Ayah text', () => {
    expect(parseCompanionStreamLine(CARD_LINE)).toBe('');
  });

  it('ignores other events and cards without a title', () => {
    expect(parseAyahResponseLine('data: {"type":"text-delta","payload":{"text":"hi"}}')).toBeNull();
    expect(readAyahResponse({ type: 'ayah-response', response: { status: 'info' } })).toBeNull();
    expect(parseAyahResponseLine('data: [DONE]')).toBeNull();
  });

  it('fills missing lists so the card never checks for undefined', () => {
    const card = readAyahResponse({ type: 'ayah-response', response: { title: 'Hi' } });
    expect(card).toMatchObject({ status: 'info', metrics: [], limitations: [], nextAction: null });
  });
});
