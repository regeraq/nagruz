import { ArrowUpRight } from "lucide-react";
import { PublicIntro } from "@/components/public-intro";
import { useSiteContent } from "@/hooks/useSiteContent";

export default function About() {
  const { t, lines, stats, aboutImage, aboutLink } = useSiteContent();

  const facts = stats("about_stats");
  return (
    <main className="vk-info vk-public vk-about">
      <PublicIntro crumb={t("about_crumb")} badge={t("about_badge")} title={t("about_title")} lead={t("about_intro")} />
      {aboutImage && <img className="vk-production" src={aboutImage} alt={t("about_title")} />}
      <section className="vk-split">
        <h2>{t("about_mission_title")}</h2>
        <div>
          <p>{t("about_mission")}</p>
          {aboutLink && <a className="inline-flex items-center gap-2 mt-4 text-primary hover:underline" href={aboutLink}>
            {t("about_link_label")} <ArrowUpRight size={18} />
          </a>}
        </div>
      </section>
      {facts.length > 0 && <dl className="vk-facts">
        {facts.map((stat, index) => (
          <div key={index}>
            <dt>{stat.label}</dt>
            <dd><strong>{stat.value}</strong>{stat.description}</dd>
          </div>
        ))}
      </dl>}
      <section className="vk-split">
        <h2>{t("about_history_title")}</h2>
        <div>
          <p>{t("about_history_p1")}</p>
          <p>{t("about_history_p2")}</p>
        </div>
      </section>
      <section className="vk-split">
        <h2>{t("about_values_title")}</h2>
        <ol>{lines("about_values").map((item, index) => <li key={index}>{item}</li>)}</ol>
      </section>
      <section className="vk-split">
        <h2>{t("about_clients_title")}</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <h3>{t("about_clients_industries_title")}</h3>
            <ul>{lines("about_clients_industries").map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div><h3>{t("about_clients_geo_title")}</h3><p>{t("about_clients_geo")}</p></div>
        </div>
      </section>
    </main>
  );
}
