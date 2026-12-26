import { createRng } from '../content/prng';

/**
 * Port number flash cards (Phase 9, D-P9-03, D-P9-14): one card per port (service → port). A
 * round shows every card once in a new random order: Show answer, then Next. No grading and no
 * spaced repetition, so every port comes back every round. Pure: no React, no storage.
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

/**
 * Well-known ports the CCNA 200-301 expects (IANA assignments), CCNA only (D-P9-13, D-P9-14):
 * the services in the exam topics, AAA and the wireless controller tunnel (CAPWAP).
 */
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
  { id: 'snmp', name: 'SNMP', what: 'device monitoring (get/set)', port: '161', transport: 'UDP' },
  {
    id: 'snmp-trap',
    name: 'SNMP trap',
    what: 'alerts sent by the device',
    port: '162',
    transport: 'UDP',
  },
  { id: 'https', name: 'HTTPS', what: 'web over TLS', port: '443', transport: 'TCP' },
  { id: 'syslog', name: 'Syslog', what: 'log messages to a server', port: '514', transport: 'UDP' },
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
  {
    id: 'capwap-control',
    name: 'CAPWAP (control)',
    what: 'lightweight AP ↔ WLC, control messages',
    port: '5246',
    transport: 'UDP',
  },
  {
    id: 'capwap-data',
    name: 'CAPWAP (data)',
    what: 'lightweight AP ↔ WLC, client traffic',
    port: '5247',
    transport: 'UDP',
  },
];

/** A round: every port once, shuffled with a Fisher-Yates shuffle. */
export function buildRound(seed: number, after?: Port): Port[] {
  const rng = createRng(seed);
  const out = [...PORTS];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  // The last card of the previous round does not open the next one.
  if (after && out.length > 1 && out[0]!.id === after.id) [out[0], out[1]] = [out[1]!, out[0]!];
  return out;
}
