import { State } from 'ts-fsrs';
import { createRng } from '../content/prng';
import type { Rating } from '../srs/rating';
import { deriveCards, isDue, type ReviewLike } from '../srs/scheduler';

/**
 * Port number flash cards (Phase 9, D-P9-03): two-way cards (service → port, port → service),
 * graded by the learner with "I knew it" / "I didn't", scheduled with the same FSRS replay as
 * the questions. Pure: no React, no storage.
 */

export interface Port {
  /** Stable id, used in card ids. */
  id: string;
  /** Service name as written in the CCNA books. */
  name: string;
  /** What it is, a few words. */
  what: string;
  port: string;
  transport: 'TCP' | 'UDP' | 'TCP and UDP';
}

/** Well-known ports the CCNA 200-301 expects (IANA assignments). */
export const PORTS: Port[] = [
  { id: 'ftp-data', name: 'FTP (data)', what: 'file transfer, data', port: '20', transport: 'TCP' },
  {
    id: 'ftp',
    name: 'FTP (control)',
    what: 'file transfer, commands',
    port: '21',
    transport: 'TCP',
  },
  { id: 'ssh', name: 'SSH', what: 'secure remote login', port: '22', transport: 'TCP' },
  {
    id: 'telnet',
    name: 'Telnet',
    what: 'remote login, not encrypted',
    port: '23',
    transport: 'TCP',
  },
  { id: 'smtp', name: 'SMTP', what: 'sending email', port: '25', transport: 'TCP' },
  { id: 'tacacs', name: 'TACACS+', what: 'AAA for device logins', port: '49', transport: 'TCP' },
  { id: 'dns', name: 'DNS', what: 'name resolution', port: '53', transport: 'TCP and UDP' },
  {
    id: 'dhcp-server',
    name: 'DHCP (server)',
    what: 'the server listens here',
    port: '67',
    transport: 'UDP',
  },
  {
    id: 'dhcp-client',
    name: 'DHCP (client)',
    what: 'the client listens here',
    port: '68',
    transport: 'UDP',
  },
  {
    id: 'tftp',
    name: 'TFTP',
    what: 'simple file transfer (IOS images, configs)',
    port: '69',
    transport: 'UDP',
  },
  { id: 'http', name: 'HTTP', what: 'web, not encrypted', port: '80', transport: 'TCP' },
  { id: 'pop3', name: 'POP3', what: 'downloading email', port: '110', transport: 'TCP' },
  { id: 'ntp', name: 'NTP', what: 'time sync', port: '123', transport: 'UDP' },
  { id: 'imap', name: 'IMAP', what: 'reading email on the server', port: '143', transport: 'TCP' },
  { id: 'snmp', name: 'SNMP', what: 'device monitoring (get/set)', port: '161', transport: 'UDP' },
  {
    id: 'snmp-trap',
    name: 'SNMP trap',
    what: 'alerts sent by the device',
    port: '162',
    transport: 'UDP',
  },
  { id: 'bgp', name: 'BGP', what: 'routing between ISPs', port: '179', transport: 'TCP' },
  { id: 'ldap', name: 'LDAP', what: 'directory lookups', port: '389', transport: 'TCP' },
  { id: 'https', name: 'HTTPS', what: 'web over TLS', port: '443', transport: 'TCP' },
  { id: 'smb', name: 'SMB', what: 'Windows file sharing', port: '445', transport: 'TCP' },
  { id: 'syslog', name: 'Syslog', what: 'log messages to a server', port: '514', transport: 'UDP' },
  { id: 'ldaps', name: 'LDAPS', what: 'LDAP over TLS', port: '636', transport: 'TCP' },
  { id: 'imaps', name: 'IMAPS', what: 'IMAP over TLS', port: '993', transport: 'TCP' },
  { id: 'pop3s', name: 'POP3S', what: 'POP3 over TLS', port: '995', transport: 'TCP' },
  {
    id: 'radius-auth',
    name: 'RADIUS (authentication)',
    what: 'AAA, login checks',
    port: '1812',
    transport: 'UDP',
  },
  {
    id: 'radius-acct',
    name: 'RADIUS (accounting)',
    what: 'AAA, usage records',
    port: '1813',
    transport: 'UDP',
  },
  { id: 'rdp', name: 'RDP', what: 'Windows remote desktop', port: '3389', transport: 'TCP' },
];

export type Direction = 'to-port' | 'to-name';

export interface FlashCard {
  /** `port.<id>.<direction>` */
  id: string;
  port: Port;
  direction: Direction;
}

export const CARDS: FlashCard[] = PORTS.flatMap((port) =>
  (['to-port', 'to-name'] as const).map((direction) => ({
    id: `port.${port.id}.${direction}`,
    port,
    direction,
  })),
);

export interface FlashReview extends ReviewLike {
  rating: Rating;
}

/** "I knew it" schedules like Good, "I didn't" like Again. */
export const KNEW: Rating = 3;
export const MISSED: Rating = 1;

/** New cards let in per round, so the deck is learnt a few at a time. */
export const NEW_PER_ROUND = 8;

export interface DeckState {
  /** Due today, most overdue first. */
  due: FlashCard[];
  /** Never seen. */
  fresh: FlashCard[];
  /** Seen and not due yet. */
  later: FlashCard[];
}

export function deckState(reviews: readonly FlashReview[], now: Date = new Date()): DeckState {
  const cards = deriveCards(reviews, { now });
  const due: { card: FlashCard; at: number }[] = [];
  const fresh: FlashCard[] = [];
  const later: FlashCard[] = [];
  for (const card of CARDS) {
    const c = cards.get(card.id);
    if (!c || c.state === State.New) fresh.push(card);
    else if (isDue(c, now)) due.push({ card, at: c.due.getTime() });
    else later.push(card);
  }
  return { due: due.sort((a, b) => a.at - b.at).map((d) => d.card), fresh, later };
}

/**
 * One round: everything due, then up to NEW_PER_ROUND new cards (the two sides of a port are
 * not shown back to back). When nothing is due and nothing is new, the round reviews the whole
 * deck ("keep going": Joseph wants an endless loop).
 */
export function buildRound(state: DeckState, seed: number): FlashCard[] {
  const rng = createRng(seed);
  const shuffle = <T>(xs: T[]) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  let round = [...state.due, ...shuffle(state.fresh).slice(0, NEW_PER_ROUND)];
  if (round.length === 0) round = shuffle([...state.later]);
  return spreadPairs(shuffle(round));
}

/** Keep the two sides of the same port apart. */
function spreadPairs(cards: FlashCard[]): FlashCard[] {
  const rest = [...cards];
  const out: FlashCard[] = [];
  while (rest.length > 0) {
    const last = out.at(-1)?.port.id;
    const i = rest.findIndex((c) => c.port.id !== last);
    out.push(rest.splice(i === -1 ? 0 : i, 1)[0]!);
  }
  return out;
}

/** A missed card comes back this many cards later in the same round (or at the end). */
export const MISSED_GAP = 4;

export function requeueMissed(queue: FlashCard[], index: number): FlashCard[] {
  const out = [...queue];
  out.splice(Math.min(out.length, index + 1 + MISSED_GAP), 0, queue[index]!);
  return out;
}
