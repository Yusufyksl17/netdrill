import { describe, expect, it } from 'vitest';
import {
  buildRound,
  CARDS,
  deckState,
  KNEW,
  MISSED,
  NEW_PER_ROUND,
  PORTS,
  requeueMissed,
  type FlashReview,
} from '@/core/drills/ports';

describe('port flash cards (D-P9-03)', () => {
  it('has the well-known ports with the right numbers', () => {
    const by = Object.fromEntries(PORTS.map((p) => [p.name, p.port]));
    expect(by).toMatchObject({
      SSH: '22',
      Telnet: '23',
      DNS: '53',
      'DHCP (server)': '67',
      'DHCP (client)': '68',
      TFTP: '69',
      HTTP: '80',
      NTP: '123',
      SNMP: '161',
      'SNMP trap': '162',
      HTTPS: '443',
      Syslog: '514',
      'TACACS+': '49',
      'RADIUS (authentication)': '1812',
    });
    expect(new Set(PORTS.map((p) => p.port)).size).toBe(PORTS.length);
    expect(CARDS).toHaveLength(PORTS.length * 2);
  });

  it('a first round lets in a few new cards, two sides of a port never back to back', () => {
    const round = buildRound(deckState([]), 1);
    expect(round).toHaveLength(NEW_PER_ROUND);
    for (let i = 1; i < round.length; i++) {
      expect(round[i]!.port.id).not.toBe(round[i - 1]!.port.id);
    }
  });

  it('known cards wait, missed cards are due again soon', () => {
    const now = new Date('2026-11-14T10:00:00');
    const reviews: FlashReview[] = [
      { questionId: CARDS[0]!.id, answeredAt: '2026-11-14T09:00:00', rating: KNEW },
      { questionId: CARDS[1]!.id, answeredAt: '2026-11-14T09:00:00', rating: MISSED },
    ];
    const today = deckState(reviews, now);
    expect(today.later.map((c) => c.id)).toContain(CARDS[0]!.id);
    const tomorrow = deckState(reviews, new Date('2026-11-15T10:00:00'));
    expect(tomorrow.due.map((c) => c.id)).toContain(CARDS[1]!.id);
    expect(tomorrow.fresh).toHaveLength(CARDS.length - 2);
  });

  it('when nothing is due or new, a round reviews the whole deck (endless loop)', () => {
    const reviews: FlashReview[] = CARDS.map((c) => ({
      questionId: c.id,
      answeredAt: '2026-11-14T09:00:00',
      rating: KNEW,
    }));
    const round = buildRound(deckState(reviews, new Date('2026-11-14T10:00:00')), 3);
    expect(round).toHaveLength(CARDS.length);
  });

  it('a missed card comes back a few cards later', () => {
    const q = CARDS.slice(0, 8);
    const out = requeueMissed(q, 1);
    expect(out).toHaveLength(9);
    expect(out[6]).toBe(q[1]);
  });
});
