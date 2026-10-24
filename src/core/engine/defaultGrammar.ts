import cliBasics from '../../../content/grammar/cli-basics.json';
import deviceHardening from '../../../content/grammar/device-hardening.json';
import eigrp from '../../../content/grammar/eigrp.json';
import etherchannel from '../../../content/grammar/etherchannel.json';
import interVlan from '../../../content/grammar/inter-vlan.json';
import l2AccessTrunk from '../../../content/grammar/l2-access-trunk.json';
import ospf from '../../../content/grammar/ospf.json';
import rip from '../../../content/grammar/rip.json';
import ssh from '../../../content/grammar/ssh.json';
import routerSubif from '../../../content/grammar/router-subif.json';
import staticRouting from '../../../content/grammar/static-routing.json';
import stp from '../../../content/grammar/stp.json';
import switchBasics from '../../../content/grammar/switch-basics.json';
import cdpLldp from '../../../content/grammar/cdp-lldp.json';
import ntp from '../../../content/grammar/ntp.json';
import dns from '../../../content/grammar/dns.json';
import syslog from '../../../content/grammar/syslog.json';
import snmp from '../../../content/grammar/snmp.json';
import dhcp from '../../../content/grammar/dhcp.json';
import acl from '../../../content/grammar/acl.json';
import nat from '../../../content/grammar/nat.json';
import ipv6 from '../../../content/grammar/ipv6.json';
import fhrp from '../../../content/grammar/fhrp.json';
import portSecurity from '../../../content/grammar/port-security.json';
import dai from '../../../content/grammar/dai.json';
import dhcpSnooping from '../../../content/grammar/dhcp-snooping.json';
import { compileGrammar, type CompiledGrammar } from './grammar';

/** Every grammar pack in `content/grammar/`, compiled once. */
export const GRAMMAR_PACKS: unknown[] = [
  cliBasics,
  deviceHardening,
  switchBasics,
  l2AccessTrunk,
  routerSubif,
  interVlan,
  staticRouting,
  rip,
  eigrp,
  ospf,
  stp,
  etherchannel,
  ssh,
  cdpLldp,
  ntp,
  dns,
  syslog,
  snmp,
  dhcp,
  acl,
  nat,
  ipv6,
  fhrp,
  portSecurity,
  dai,
  dhcpSnooping,
];

let cached: CompiledGrammar | undefined;

export function defaultGrammar(): CompiledGrammar {
  cached ??= compileGrammar(GRAMMAR_PACKS);
  return cached;
}
