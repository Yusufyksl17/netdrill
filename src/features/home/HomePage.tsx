import { PagePlaceholder } from '@/components/PagePlaceholder';

export function HomePage() {
  return (
    <PagePlaceholder
      title="Home"
      description="Today's plan, daily goal and streak."
      phase="Phase 4 (SRS + mastery)"
    >
      <div className="overflow-hidden rounded-lg bg-term-bg p-4 font-mono text-sm text-[#e6edf3]">
        <p>
          <span className="text-term-prompt">SW1(config)#</span> vlan 10
        </p>
        <p>
          <span className="text-term-prompt">SW1(config-vlan)#</span> name SALES
          <span className="ml-0.5 inline-block w-2 animate-pulse bg-term-prompt">&nbsp;</span>
        </p>
      </div>
    </PagePlaceholder>
  );
}
