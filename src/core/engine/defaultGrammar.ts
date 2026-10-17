import cliBasics from '../../../content/grammar/cli-basics.json';
import deviceHardening from '../../../content/grammar/device-hardening.json';
import eigrp from '../../../content/grammar/eigrp.json';
import etherchannel from '../../../content/grammar/etherchannel.json';
import interVlan from '../../../content/grammar/inter-vlan.json';
import l2AccessTrunk from '../../../content/grammar/l2-access-trunk.json';
import ospf from '../../../content/grammar/ospf.json';
import rip from '../../../content/grammar/rip.json';
import routerSubif from '../../../content/grammar/router-subif.json';
import staticRouting from '../../../content/grammar/static-routing.json';
import stp from '../../../content/grammar/stp.json';
import switchBasics from '../../../content/grammar/switch-basics.json';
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
];

let cached: CompiledGrammar | undefined;

export function defaultGrammar(): CompiledGrammar {
  cached ??= compileGrammar(GRAMMAR_PACKS);
  return cached;
}
