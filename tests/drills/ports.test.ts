import { describe, expect, it } from 'vitest';
import { buildRound, PORTS } from '@/core/drills/ports';

describe('port flash cards (D-P9-03, D-P9-14)', () => {
  it('has the CCNA ports with the right numbers', () => {
    const by = Object.fromEntries(PORTS.map((p) => [p.name, p.port]));
    expect(by).toMatchObject({
      'FTP (data)': '20',
      'FTP (control)': '21',
      SSH: '22',
      Telnet: '23',
      SMTP: '25',
      'TACACS+': '49',
      DNS: '53',
      'DHCP (server)': '67',
      'DHCP (client)': '68',
      TFTP: '69',
      HTTP: '80',
      POP3: '110',
      NTP: '123',
      SNMP: '161',
      'SNMP trap': '162',
      HTTPS: '443',
      Syslog: '514',
      'RADIUS (authentication)': '1812',
      'RADIUS (accounting)': '1813',
      'CAPWAP (control)': '5246',
      'CAPWAP (data)': '5247',
    });
    expect(PORTS).toHaveLength(21);
    expect(new Set(PORTS.map((p) => p.port)).size).toBe(PORTS.length);
    expect(new Set(PORTS.map((p) => p.id)).size).toBe(PORTS.length);
  });

  it('a round holds every port exactly once', () => {
    const round = buildRound(1);
    expect(round).toHaveLength(PORTS.length);
    expect(new Set(round.map((p) => p.id))).toEqual(new Set(PORTS.map((p) => p.id)));
  });

  it('a new round has a new order, and never opens with the card that ended the last one', () => {
    const orders = new Set(
      [1, 2, 3, 4, 5].map((s) =>
        buildRound(s)
          .map((p) => p.id)
          .join(),
      ),
    );
    expect(orders.size).toBeGreaterThan(1);
    for (let seed = 0; seed < 50; seed++) {
      const last = buildRound(seed).at(-1)!;
      expect(buildRound(seed + 1, last)[0]!.id).not.toBe(last.id);
      expect(buildRound(seed + 1, PORTS[0])[0]!.id).not.toBe(PORTS[0]!.id);
    }
  });
});
