import { Breadcrumbs } from "@/components/breadcrumbs";

export function PublicIntro({ crumb, badge, title, lead }: {
  crumb: string; badge: string; title: string; lead: string;
}) {
  return (
    <header className="vk-public-intro">
      <Breadcrumbs items={[{ label: crumb }]} />
      <h1>{title}</h1>
      <p>{lead}</p>
      {badge !== crumb && <span className="vk-caption">{badge}</span>}
    </header>
  );
}
