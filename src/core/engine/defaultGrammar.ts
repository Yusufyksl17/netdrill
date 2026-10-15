import cliBasics from '../../../content/grammar/cli-basics.json';
import etherchannel from '../../../content/grammar/etherchannel.json';
import l2AccessTrunk from '../../../content/grammar/l2-access-trunk.json';
import ospf from '../../../content/grammar/ospf.json';
import routerSubif from '../../../content/grammar/router-subif.json';
import staticRouting from '../../../content/grammar/static-routing.json';
import stp from '../../../content/grammar/stp.json';
import { compileGrammar, type CompiledGrammar } from './grammar';

/** Every grammar pack in `content/grammar/`, compiled once. */
export const GRAMMAR_PACKS: unknown[] = [
  cliBasics,
  l2AccessTrunk,
  routerSubif,
  staticRouting,
  ospf,
  stp,
  etherchannel,
];

let cached: CompiledGrammar | undefined;

export function defaultGrammar(): CompiledGrammar {
  cached ??= compileGrammar(GRAMMAR_PACKS);
  return cached;
}
